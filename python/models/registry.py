"""Lightweight registry that discovers SegmentationModel subclasses."""

from __future__ import annotations

from typing import Dict

from models.base import SegmentationModel
from models.prostate_3d import Prostate3DUNet


_REGISTRY: Dict[str, SegmentationModel] = {}


def _register(model: SegmentationModel) -> None:
    _REGISTRY[model.info.id] = model


# Add every shipped model here. End users adding their own can either edit
# this file or import their plugin module before the FastAPI app starts.
_register(Prostate3DUNet())


def list_models() -> list[SegmentationModel]:
    return list(_REGISTRY.values())


def get_model(model_id: str) -> SegmentationModel | None:
    return _REGISTRY.get(model_id)
