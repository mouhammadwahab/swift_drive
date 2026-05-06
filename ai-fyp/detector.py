from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, List, Tuple

import numpy as np


@dataclass
class ModelState:
    model_path: Path
    device: str
    imgsz: int
    conf: float
    iou: float
    loaded: bool = False
    ultralytics_version: str | None = None

    _model: Any | None = None

    def load(self) -> None:
        if self.loaded and self._model is not None:
            return

        try:
            from ultralytics import YOLO
            import ultralytics
            import torch
        except Exception as exc:  # pragma: no cover
            raise RuntimeError(
                "Missing dependencies. Install ultralytics/torch/opencv."
            ) from exc

        self.ultralytics_version = getattr(ultralytics, "__version__", None)

        # Resolve model path relative to this file
        mp = self.model_path
        if not mp.is_absolute():
            mp = (Path(__file__).resolve().parent / mp).resolve()
        self.model_path = mp

        if not self.model_path.exists():
            raise RuntimeError(f"Model not found at {self.model_path}")

        # Pick device
        env_device = os.getenv("DEVICE")
        if env_device:
            self.device = env_device
        else:
            self.device = "cuda" if torch.cuda.is_available() else "cpu"

        model = YOLO(str(self.model_path))

        # Speed optimizations
        try:
            model.fuse()
        except Exception:
            pass

        self._model = model
        self.loaded = True

        # Optional warmup (helps reduce first-request latency)
        try:
            dummy = np.zeros((self.imgsz, self.imgsz, 3), dtype=np.uint8)
            _ = self._model.predict(
                dummy,
                imgsz=self.imgsz,
                conf=self.conf,
                iou=self.iou,
                device=self.device,
                verbose=False,
            )
        except Exception:
            # Warmup failure shouldn't crash the service.
            pass

    def predict(self, img_bgr: np.ndarray) -> Tuple[List[dict[str, Any]], np.ndarray]:
        if not self.loaded or self._model is None:
            self.load()

        # Ultralytics accepts numpy arrays; plot() returns annotated BGR image.
        results = self._model.predict(
            img_bgr,
            imgsz=self.imgsz,
            conf=self.conf,
            iou=self.iou,
            device=self.device,
            verbose=False,
        )

        if not results:
            return [], img_bgr

        r0 = results[0]
        annotated = r0.plot()  # numpy array

        detections: List[dict[str, Any]] = []
        boxes = getattr(r0, "boxes", None)
        if boxes is None:
            return detections, annotated

        names = getattr(self._model, "names", {}) or {}

        for b in boxes:
            cls_id = int(b.cls)
            conf = float(b.conf)
            xyxy = b.xyxy.tolist()
            # xyxy is typically shape (1,4)
            bbox = xyxy[0] if xyxy and isinstance(xyxy[0], list) else xyxy

            detections.append(
                {
                    "class": names.get(cls_id, str(cls_id)),
                    "confidence": conf,
                    "bbox": bbox,
                }
            )

        return detections, annotated


_model_state: ModelState | None = None


def get_model_state() -> ModelState:
    global _model_state
    if _model_state is None:
        _model_state = ModelState(
            model_path=Path(os.getenv("MODEL_PATH", "model/best.pt")),
            device=os.getenv("DEVICE", ""),
            imgsz=int(os.getenv("IMG_SIZE", "640")),
            conf=float(os.getenv("CONF", "0.25")),
            iou=float(os.getenv("IOU", "0.45")),
        )
    return _model_state
