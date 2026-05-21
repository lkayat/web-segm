"""Wraps a 3-D prostate-segmentation U-Net.

The current implementation is a *placeholder* that returns a centered
ellipsoidal mask so the rest of the app can be tested end-to-end without
real model weights. To plug in a real model:

  1. Add `torch` (or your framework of choice) to requirements.txt.
  2. Drop the model weights file alongside this script (or pass the path
     via an env var).
  3. Replace `_predict_placeholder` with the real forward pass — load the
     model in __init__, normalize / resample the input volume to the
     expected shape, run inference, and post-process to a uint8 mask of
     the input shape.

Reference repos:
  - https://github.com/amanbasu/3d-prostate-segmentation
  - https://github.com/AIEMMU/MRI_Prostate
  - https://github.com/sulaimanvesal/ProstateMRISegmentation
"""

from __future__ import annotations

import numpy as np

from models.base import ModelInfo, SegmentationModel


class Prostate3DUNet(SegmentationModel):
    info = ModelInfo(
        id="prostate-3d-unet-placeholder",
        display_name="Prostate 3D U-Net (placeholder)",
        description=(
            "Placeholder model that emits a centered ellipsoid the size of an "
            "average prostate. Swap in real weights via prostate_3d.py."
        ),
        input_modality="T2W-axial",
        output_classes=["prostate"],
    )

    def __init__(self) -> None:
        # Real implementation: load model weights here (e.g. torch.load(...)).
        # The placeholder needs no state.
        pass

    def infer(
        self, volume: np.ndarray, spacing: tuple[float, float, float]
    ) -> np.ndarray:
        return _predict_placeholder(volume, spacing)


def _predict_placeholder(
    volume: np.ndarray, spacing: tuple[float, float, float]
) -> np.ndarray:
    if volume.ndim != 3:
        raise ValueError(f"Expected 3-D (z, y, x) input, got shape {volume.shape}")
    z_dim, y_dim, x_dim = volume.shape
    # Target a 4 cm x 3 cm x 3 cm ellipsoid at the volume center. spacing is
    # (z_mm, y_mm, x_mm).
    target_mm = np.array([40.0, 30.0, 30.0])
    radii = np.maximum(target_mm / (2.0 * np.array(spacing)), 1.0)
    cz, cy, cx = z_dim / 2.0, y_dim / 2.0, x_dim / 2.0
    z = np.arange(z_dim)[:, None, None]
    y = np.arange(y_dim)[None, :, None]
    x = np.arange(x_dim)[None, None, :]
    norm = ((z - cz) / radii[0]) ** 2 + ((y - cy) / radii[1]) ** 2 + (
        (x - cx) / radii[2]
    ) ** 2
    return (norm <= 1.0).astype(np.uint8)
