"""Unit tests for blank/blur heuristics (no YOLO download)."""

from __future__ import annotations

import numpy as np
import pytest

from image_gates import blank_and_blur_metrics, run_image_gates


def test_uniform_image_low_variance() -> None:
    img = np.full((480, 640, 3), 40, dtype=np.uint8)
    m = blank_and_blur_metrics(img)
    assert m["gray_variance"] < 18.0


def test_noise_high_variance() -> None:
    rng = np.random.default_rng(0)
    img = rng.integers(0, 256, size=(480, 640, 3), dtype=np.uint8)
    m = blank_and_blur_metrics(img)
    assert m["gray_variance"] > 100.0


def test_validation_skipped_no_vehicle_call(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("VALIDATION_ENABLED", "false")
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    v = run_image_gates(img)
    assert v["accepted"] is True
    assert v.get("validation_skipped") is True
