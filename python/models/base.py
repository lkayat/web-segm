"""Common interface for prostate-MRI segmentation models.

A model plugin only needs to implement `infer()` and provide static metadata.
The web-segm sidecar dynamically discovers everything in `models/` and
exposes it through `/models` and `/segment/{model_id}`.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass

import numpy as np


@dataclass
class ModelInfo:
    id: str
    display_name: str
    description: str
    input_modality: str  # e.g. "T2W-axial"
    output_classes: list[str]  # e.g. ["prostate"] or ["pz", "tz", "cz"]


class SegmentationModel(ABC):
    info: ModelInfo

    @abstractmethod
    def infer(self, volume: np.ndarray, spacing: tuple[float, float, float]) -> np.ndarray:
        """Run inference on a 3-D volume (z, y, x) and return a 3-D mask of
        the same shape with dtype uint8. Multi-class output uses integer
        labels; binary output uses {0, 1}.
        """
        raise NotImplementedError
