# web-segm Python sidecar

Local FastAPI service that runs prostate-MRI segmentation models on demand.
The Electron shell (Phase 7) launches it automatically; this README covers
running it standalone during development.

## Setup

From the project root:

```bash
python -m venv .venv
source .venv/bin/activate           # Windows: .venv\Scripts\activate
pip install -r python/requirements.txt
```

## Run

```bash
uvicorn python.app:app --host 127.0.0.1 --port 8765 --reload
```

Then:

```bash
curl http://127.0.0.1:8765/health
curl http://127.0.0.1:8765/models
```

## Adding a real model

The shipped `prostate-3d-unet-placeholder` returns a centered ellipsoid so
the rest of the app can be tested end-to-end. To plug in a real model:

1. Add `torch` (or your framework) to `requirements.txt` and reinstall.
2. Drop your weights file alongside `python/models/prostate_3d.py`.
3. Edit `Prostate3DUNet.__init__` to load the model, and replace
   `_predict_placeholder` with a real forward pass that returns a uint8 mask
   of the same shape as the input volume.

To register a second model, copy `prostate_3d.py` and register the new
class in `python/models/registry.py`.
