"""COCO YOLO for vehicle presence and cropping (separate from damage model)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, List, Tuple

import numpy as np

# COCO 80-class names used by Ultralytics yolov8n.pt
_COCO_VEHICLE_NAMES = frozenset({"car", "truck", "bus", "motorcycle"})


@dataclass
class VehicleModelState:
    model_path: Path
    device: str
    imgsz: int
    conf: float
    iou: float
    min_area_ratio: float
    loaded: bool = False
    _model: Any = None

    def load(self) -> None:
        if self.loaded and self._model is not None:
            return
        try:
            from ultralytics import YOLO
            import torch
        except Exception as exc:  # pragma: no cover
            raise RuntimeError("Missing ultralytics/torch for vehicle model.") from exc

        mp = self.model_path
        if not mp.is_absolute():
            mp = (Path(__file__).resolve().parent / mp).resolve()
        self.model_path = mp

        env_device = os.getenv("DEVICE")
        if env_device:
            self.device = env_device
        else:
            self.device = "cuda" if torch.cuda.is_available() else "cpu"

        # Path may be yolov8n.pt (downloads) or local .pt
        self._model = YOLO(str(self.model_path))
        try:
            self._model.fuse()
        except Exception:
            pass
        self.loaded = True

    def predict_raw(self, img_bgr: np.ndarray, *, conf: float | None = None) -> Any:
        if not self.loaded or self._model is None:
            self.load()
        c = self.conf if conf is None else conf
        return self._model.predict(
            img_bgr,
            imgsz=self.imgsz,
            conf=c,
            iou=self.iou,
            device=self.device,
            verbose=False,
        )


_vehicle_state: VehicleModelState | None = None


def get_vehicle_model_state() -> VehicleModelState:
    global _vehicle_state
    if _vehicle_state is None:
        default_pt = os.getenv("VEHICLE_MODEL_PATH", "yolov8n.pt")
        _vehicle_state = VehicleModelState(
            model_path=Path(default_pt),
            device=os.getenv("DEVICE", ""),
            imgsz=int(os.getenv("VEHICLE_IMG_SIZE", "640")),
            conf=float(os.getenv("VEHICLE_CONF", "0.25")),
            iou=float(os.getenv("VEHICLE_IOU", "0.45")),
            min_area_ratio=float(os.getenv("VEHICLE_MIN_AREA_RATIO", "0.02")),
        )
    return _vehicle_state


def _best_vehicle_from_results(
    img_bgr: np.ndarray,
    st: VehicleModelState,
    results: Any,
    min_area_ratio: float,
) -> dict[str, Any] | None:
    if not results:
        return None
    r0 = results[0]
    boxes = getattr(r0, "boxes", None)
    if boxes is None or len(boxes) == 0:
        return None
    names = getattr(st._model, "names", {}) or {}
    ih, iw = img_bgr.shape[:2]
    img_area = float(max(1, ih * iw))

    best: dict[str, Any] | None = None
    best_area = 0.0

    for b in boxes:
        cls_id = int(b.cls)
        conf = float(b.conf)
        name = str(names.get(cls_id, "")).lower()
        if name not in _COCO_VEHICLE_NAMES:
            continue
        xyxy = b.xyxy.tolist()
        bbox = xyxy[0] if xyxy and isinstance(xyxy[0], list) else xyxy
        x1, y1, x2, y2 = [float(v) for v in bbox]
        bw = max(0.0, x2 - x1)
        bh = max(0.0, y2 - y1)
        area = bw * bh
        if area / img_area < min_area_ratio:
            continue
        if area > best_area:
            best_area = area
            best = {
                "class": names.get(cls_id, str(cls_id)),
                "confidence": conf,
                "bbox": [x1, y1, x2, y2],
            }

    return best


def best_vehicle_detection(
    img_bgr: np.ndarray, state: VehicleModelState | None = None
) -> dict[str, Any] | None:
    """Largest COCO vehicle box. Retries with lower conf / area if the first pass finds nothing."""
    st = state or get_vehicle_model_state()
    results = st.predict_raw(img_bgr)
    det = _best_vehicle_from_results(img_bgr, st, results, st.min_area_ratio)
    if det is not None:
        return det

    retry_conf = max(
        float(os.getenv("VEHICLE_RETRY_CONF_FLOOR", "0.15")),
        st.conf * float(os.getenv("VEHICLE_RETRY_CONF_MULT", "0.55")),
    )
    retry_area = max(
        float(os.getenv("VEHICLE_RETRY_AREA_FLOOR", "0.008")),
        st.min_area_ratio * float(os.getenv("VEHICLE_RETRY_AREA_MULT", "0.45")),
    )
    results2 = st.predict_raw(img_bgr, conf=retry_conf)
    return _best_vehicle_from_results(img_bgr, st, results2, retry_area)


def crop_bbox(img_bgr: np.ndarray, bbox: List[float], pad: float = 0.02) -> np.ndarray:
    """Crop with optional relative padding; clipped to image bounds."""
    h, w = img_bgr.shape[:2]
    x1, y1, x2, y2 = [float(v) for v in bbox]
    pw = (x2 - x1) * pad
    ph = (y2 - y1) * pad
    x1 = max(0, int(x1 - pw))
    y1 = max(0, int(y1 - ph))
    x2 = min(w, int(x2 + pw))
    y2 = min(h, int(y2 + ph))
    if x2 <= x1 or y2 <= y1:
        return img_bgr.copy()
    return img_bgr[y1:y2, x1:x2].copy()


def largest_vehicle_crop(
    img_bgr: np.ndarray, state: VehicleModelState | None = None
) -> Tuple[np.ndarray, dict[str, Any]]:
    """Return crop and meta. Falls back to full image if no vehicle found."""
    det = best_vehicle_detection(img_bgr, state)
    if det is None:
        return img_bgr.copy(), {"fallback": "full_image", "vehicle_found": False}
    crop = crop_bbox(img_bgr, det["bbox"])
    if crop.size == 0:
        return img_bgr.copy(), {"fallback": "full_image", "vehicle_found": False}
    return crop, {"vehicle_found": True, "detection": det}
