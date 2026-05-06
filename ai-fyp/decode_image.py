"""Decode upload bytes to BGR with EXIF orientation (fixes many mobile-camera uploads)."""

from __future__ import annotations

import io
from typing import Optional

import cv2
import numpy as np


def decode_image_bytes_to_bgr(content: bytes) -> Optional[np.ndarray]:
    """
    Prefer Pillow + EXIF transpose so portrait shots match what users see.
    Falls back to cv2.imdecode if Pillow fails.
    """
    if not content:
        return None
    try:
        from PIL import Image, ImageOps

        pil = Image.open(io.BytesIO(content))
        pil = ImageOps.exif_transpose(pil)
        if pil.mode != "RGB":
            pil = pil.convert("RGB")
        rgb = np.asarray(pil)
        if rgb.size == 0:
            return None
        return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except Exception:
        buf = np.frombuffer(content, dtype=np.uint8)
        return cv2.imdecode(buf, cv2.IMREAD_COLOR)
