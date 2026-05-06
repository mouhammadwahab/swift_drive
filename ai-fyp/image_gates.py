"""Pre-inference checks: blank / non-informative frames and vehicle presence."""

from __future__ import annotations

import os
from typing import Any

import cv2
import numpy as np

from vehicle_detector import best_vehicle_detection, get_vehicle_model_state


def _validation_enabled() -> bool:
    return os.getenv("VALIDATION_ENABLED", "true").lower() in ("1", "true", "yes")


def blank_and_blur_metrics(img_bgr: np.ndarray) -> dict[str, float]:
    """Variance (uniformity) and Laplacian variance (sharpness proxy)."""
    small = cv2.resize(img_bgr, (256, 256), interpolation=cv2.INTER_AREA)
    gray_u8 = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    variance = float(np.var(gray_u8.astype(np.float32)))
    lap = cv2.Laplacian(gray_u8, cv2.CV_64F)
    laplacian_variance = float(lap.var())
    return {"gray_variance": variance, "laplacian_variance": laplacian_variance}


def run_image_gates(img_bgr: np.ndarray) -> dict[str, Any]:
    """
    Returns validation dict:
      accepted, reject_reason (code or null), blank_score (gray variance),
      laplacian_variance, vehicle_found, vehicle_best_class, vehicle_confidence
    """
    if not _validation_enabled():
        return {
            "accepted": True,
            "reject_reason": None,
            "blank_score": None,
            "laplacian_variance": None,
            "vehicle_found": True,
            "vehicle_best_class": None,
            "vehicle_confidence": None,
            "validation_skipped": True,
        }

    blank_min = float(os.getenv("BLANK_VARIANCE_MIN", "18.0"))
    blur_min = float(os.getenv("BLUR_LAPLACIAN_MIN", "8.0"))

    m = blank_and_blur_metrics(img_bgr)
    gv = m["gray_variance"]
    lv = m["laplacian_variance"]

    if gv < blank_min:
        return {
            "accepted": False,
            "reject_reason": "blank_image",
            "blank_score": gv,
            "laplacian_variance": lv,
            "vehicle_found": False,
            "vehicle_best_class": None,
            "vehicle_confidence": None,
        }

    if lv < blur_min:
        return {
            "accepted": False,
            "reject_reason": "too_blurry",
            "blank_score": gv,
            "laplacian_variance": lv,
            "vehicle_found": False,
            "vehicle_best_class": None,
            "vehicle_confidence": None,
        }

    vstate = get_vehicle_model_state()
    det = best_vehicle_detection(img_bgr, vstate)
    if det is None:
        return {
            "accepted": False,
            "reject_reason": "no_vehicle",
            "blank_score": gv,
            "laplacian_variance": lv,
            "vehicle_found": False,
            "vehicle_best_class": None,
            "vehicle_confidence": None,
        }

    return {
        "accepted": True,
        "reject_reason": None,
        "blank_score": gv,
        "laplacian_variance": lv,
        "vehicle_found": True,
        "vehicle_best_class": det.get("class"),
        "vehicle_confidence": det.get("confidence"),
    }
