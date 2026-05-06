"""Set-level same-vehicle check from image URLs or base64."""

from __future__ import annotations

import base64
import os
from typing import Any

import numpy as np
import requests

from decode_image import decode_image_bytes_to_bgr
from vehicle_detector import get_vehicle_model_state, largest_vehicle_crop
from vehicle_embedding import embed_crop_bgr


def _decode_image_from_string(s: str) -> np.ndarray | None:
    t = (s or "").strip()
    if not t:
        return None
    low = t.lower()
    if low.startswith("http://") or low.startswith("https://"):
        try:
            r = requests.get(t, timeout=20)
            r.raise_for_status()
            return decode_image_bytes_to_bgr(r.content)
        except Exception:
            return None
    try:
        raw = base64.b64decode(t, validate=False)
        return decode_image_bytes_to_bgr(raw)
    except Exception:
        return None


def _centroid_cosine(a: np.ndarray, b: np.ndarray) -> float:
    """a, b shape (n,d) and (m,d), unit rows. Cosine between mean vectors."""
    if a.size == 0 or b.size == 0:
        return 0.0
    ca = np.mean(a, axis=0)
    cb = np.mean(b, axis=0)
    na = np.linalg.norm(ca)
    nb = np.linalg.norm(cb)
    if na < 1e-8 or nb < 1e-8:
        return 0.0
    ca = ca / na
    cb = cb / nb
    return float(np.clip(np.dot(ca, cb), -1.0, 1.0))


METHOD_VERSION = "resnet18_imagenet_centroid_v1"


def verify_same_vehicle_sets(
    before_images: list[str],
    after_images: list[str],
) -> dict[str, Any]:
    """
    Decode each image, crop vehicle, embed. Compare pre/post centroid cosine.
    Loads YOLO/ResNet only if at least one image decodes on each side.
    """
    high = float(os.getenv("SAME_CAR_HIGH_THRESHOLD", "0.72"))
    low = float(os.getenv("SAME_CAR_LOW_THRESHOLD", "0.52"))

    warnings: list[str] = []
    before_decoded: list[np.ndarray] = []
    for i, s in enumerate(before_images or []):
        img = _decode_image_from_string(s)
        if img is None:
            warnings.append(f"before[{i}]: decode_failed")
        else:
            before_decoded.append(img)

    after_decoded: list[np.ndarray] = []
    for i, s in enumerate(after_images or []):
        img = _decode_image_from_string(s)
        if img is None:
            warnings.append(f"after[{i}]: decode_failed")
        else:
            after_decoded.append(img)

    if not before_decoded or not after_decoded:
        w = list(warnings)
        w.append("insufficient_images_for_comparison")
        return {
            "same_car_score": None,
            "verdict": "uncertain",
            "method_version": METHOD_VERSION,
            "before_embeddings_count": 0,
            "after_embeddings_count": 0,
            "warnings": w,
        }

    vstate = get_vehicle_model_state()
    vstate.load()

    pre_embs: list[np.ndarray] = []
    for idx, img in enumerate(before_decoded):
        crop, _meta = largest_vehicle_crop(img, vstate)
        try:
            pre_embs.append(embed_crop_bgr(crop))
        except Exception as exc:
            warnings.append(f"before_embed[{idx}]: embed_failed:{str(exc)}")

    post_embs: list[np.ndarray] = []
    for idx, img in enumerate(after_decoded):
        crop, _meta = largest_vehicle_crop(img, vstate)
        try:
            post_embs.append(embed_crop_bgr(crop))
        except Exception as exc:
            warnings.append(f"after_embed[{idx}]: embed_failed:{str(exc)}")

    if not pre_embs or not post_embs:
        w = list(warnings)
        w.append("insufficient_images_for_comparison")
        return {
            "same_car_score": None,
            "verdict": "uncertain",
            "method_version": METHOD_VERSION,
            "before_embeddings_count": len(pre_embs),
            "after_embeddings_count": len(post_embs),
            "warnings": w,
        }

    A = np.stack(pre_embs, axis=0)
    B = np.stack(post_embs, axis=0)
    score = _centroid_cosine(A, B)

    if score >= high:
        verdict = "likely_same"
    elif score <= low:
        verdict = "likely_different"
    else:
        verdict = "uncertain"

    return {
        "same_car_score": round(score, 4),
        "verdict": verdict,
        "method_version": METHOD_VERSION,
        "before_embeddings_count": len(pre_embs),
        "after_embeddings_count": len(post_embs),
        "warnings": warnings,
        "thresholds": {"high": high, "low": low},
    }
