"""FastAPI sidecar that runs prostate-MRI segmentation models on demand.

Run locally:
    uvicorn python.app:app --host 127.0.0.1 --port 8765 --reload

The Electron shell (Phase 7) spawns this process and discovers its port via
the standard stdout startup banner. CORS is enabled for localhost only so
the Next.js renderer can call it directly during development.
"""

from __future__ import annotations

import io
import os
import tempfile
from typing import Annotated

import nibabel as nib
import numpy as np
import pydicom
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from models import registry

APP_VERSION = "1.1.0"

app = FastAPI(title="web-segm sidecar", version=APP_VERSION)

# The renderer runs on http://localhost:3000 in dev and from a file:// URL in
# the Electron build. Allow both, plus the bare localhost ports we might use.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "file://",
        "*",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ModelInfoOut(BaseModel):
    id: str
    display_name: str
    description: str
    input_modality: str
    output_classes: list[str]


class HealthOut(BaseModel):
    ok: bool
    version: str
    model_count: int


@app.get("/health", response_model=HealthOut)
def health() -> HealthOut:
    return HealthOut(ok=True, version=APP_VERSION, model_count=len(registry.list_models()))


@app.get("/models", response_model=list[ModelInfoOut])
def models() -> list[ModelInfoOut]:
    out: list[ModelInfoOut] = []
    for m in registry.list_models():
        info = m.info
        out.append(
            ModelInfoOut(
                id=info.id,
                display_name=info.display_name,
                description=info.description,
                input_modality=info.input_modality,
                output_classes=info.output_classes,
            )
        )
    return out


def _load_volume_from_dicoms(files: list[UploadFile]) -> tuple[np.ndarray, tuple[float, float, float], dict]:
    """Read uploaded DICOM files, sort by image position, stack to a 3-D
    volume. Returns (volume_zyx, spacing_zyx_mm, metadata)."""
    datasets: list[pydicom.Dataset] = []
    for f in files:
        data = f.file.read()
        try:
            ds = pydicom.dcmread(io.BytesIO(data), stop_before_pixels=False, force=True)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"{f.filename}: not a valid DICOM ({e})")
        if not hasattr(ds, "pixel_array"):
            continue
        datasets.append(ds)
    if not datasets:
        raise HTTPException(status_code=400, detail="No DICOM pixel data uploaded.")

    # Sort along the slice normal.
    iop = getattr(datasets[0], "ImageOrientationPatient", None)
    if iop is not None and len(iop) == 6:
        r = np.array(iop[:3], dtype=float)
        c = np.array(iop[3:], dtype=float)
        n = np.cross(r, c)

        def key(ds: pydicom.Dataset) -> float:
            ipp = getattr(ds, "ImagePositionPatient", [0, 0, 0])
            return float(np.dot(np.array(ipp, dtype=float), n))

        datasets.sort(key=key)
    else:
        datasets.sort(key=lambda d: int(getattr(d, "InstanceNumber", 0)))

    slices = [ds.pixel_array for ds in datasets]
    if any(s.shape != slices[0].shape for s in slices):
        raise HTTPException(status_code=400, detail="Inconsistent slice shapes — not a single coherent series.")
    volume = np.stack(slices, axis=0).astype(np.float32)

    # Spacing in mm (z, y, x).
    first = datasets[0]
    ps = getattr(first, "PixelSpacing", [1.0, 1.0])
    z_spacing = float(getattr(first, "SliceThickness", 1.0))
    if len(datasets) > 1:
        ipp0 = np.array(getattr(datasets[0], "ImagePositionPatient", [0, 0, 0]), dtype=float)
        ipp1 = np.array(getattr(datasets[1], "ImagePositionPatient", [0, 0, 0]), dtype=float)
        diff = float(np.linalg.norm(ipp1 - ipp0))
        if diff > 0:
            z_spacing = diff
    spacing = (z_spacing, float(ps[0]), float(ps[1]))

    meta = {
        "series_description": getattr(first, "SeriesDescription", ""),
        "series_uid": getattr(first, "SeriesInstanceUID", ""),
        "modality": getattr(first, "Modality", "MR"),
        "ipp_first": list(getattr(first, "ImagePositionPatient", [0.0, 0.0, 0.0])),
        "iop": list(getattr(first, "ImageOrientationPatient", [1, 0, 0, 0, 1, 0])),
        "pixel_spacing": [float(ps[0]), float(ps[1])],
        "slice_thickness": z_spacing,
        "slice_count": len(datasets),
        "rows": int(first.Rows),
        "columns": int(first.Columns),
    }
    return volume, spacing, meta


def _nifti_from_mask(mask: np.ndarray, spacing: tuple[float, float, float], meta: dict) -> bytes:
    """Wrap a (z, y, x) uint8 mask in a NIfTI-1 .nii.gz buffer."""
    if mask.dtype != np.uint8:
        mask = mask.astype(np.uint8)
    # NIfTI expects (x, y, z) by convention — transpose.
    arr = mask.transpose(2, 1, 0)
    # Build an affine from DICOM IPP/IOP/spacing (LPS->RAS).
    iop = meta.get("iop") or [1, 0, 0, 0, 1, 0]
    r = np.array(iop[:3], dtype=float)
    c = np.array(iop[3:], dtype=float)
    n = np.cross(r, c)
    sx, sy = meta["pixel_spacing"]
    sz = meta["slice_thickness"]
    rot = np.column_stack((r * sx, c * sy, n * sz))
    origin = np.array(meta.get("ipp_first") or [0, 0, 0], dtype=float)
    # LPS -> RAS: negate first two axes.
    flip = np.diag([-1, -1, 1])
    affine = np.eye(4)
    affine[:3, :3] = flip @ rot
    affine[:3, 3] = flip @ origin
    img = nib.Nifti1Image(arr, affine)
    img.header.set_xyzt_units("mm")
    with tempfile.NamedTemporaryFile(suffix=".nii.gz", delete=False) as tmp:
        path = tmp.name
    try:
        nib.save(img, path)
        with open(path, "rb") as fh:
            return fh.read()
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


@app.post("/segment/{model_id}")
async def segment(
    model_id: str,
    files: Annotated[list[UploadFile], File(..., description="DICOM series files")],
    return_format: Annotated[str, Form()] = "nifti",
):
    model = registry.get_model(model_id)
    if not model:
        raise HTTPException(status_code=404, detail=f"Unknown model '{model_id}'.")
    volume, spacing, meta = _load_volume_from_dicoms(files)
    try:
        mask = model.infer(volume, spacing)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference failed: {e}")
    if mask.shape != volume.shape:
        raise HTTPException(
            status_code=500,
            detail=f"Model returned shape {mask.shape}, expected {volume.shape}.",
        )
    if return_format == "raw":
        return Response(content=mask.tobytes(), media_type="application/octet-stream")
    return Response(
        content=_nifti_from_mask(mask, spacing, meta),
        media_type="application/gzip",
        headers={"X-Mask-Shape": ",".join(str(d) for d in mask.shape)},
    )


if __name__ == "__main__":
    import argparse
    import uvicorn

    parser = argparse.ArgumentParser(description="web-segm AI sidecar")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    uvicorn.run(app, host=args.host, port=args.port)
