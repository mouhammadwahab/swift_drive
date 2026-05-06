"""Damage comparison utilities.

This module compares two detection lists (before/after) and classifies damages as:
- existing: matches a prior detection of the same class
- new: not matched to any prior detection of the same class

Matching rules:
- Prefer IoU matching for same-class boxes.
- If IoU is below the threshold but the center distance is small, still match.

Detection format:
    {
        "class": str,
        "confidence": float,
        "bbox": [x1, y1, x2, y2]
    }
"""

from __future__ import annotations

import math
from typing import Any, Dict, Iterable, List, Optional, Tuple


BBox = Tuple[float, float, float, float]
Detection = Dict[str, Any]


def _to_bbox(bbox: Iterable[float]) -> BBox:
    x1, y1, x2, y2 = [float(v) for v in bbox]
    # Normalize just in case coordinates are reversed
    if x2 < x1:
        x1, x2 = x2, x1
    if y2 < y1:
        y1, y2 = y2, y1
    return x1, y1, x2, y2


def bbox_iou(box_a: Iterable[float], box_b: Iterable[float]) -> float:
    """Compute Intersection-over-Union (IoU) for two axis-aligned bboxes.

    Args:
        box_a, box_b: [x1, y1, x2, y2]

    Returns:
        IoU in [0, 1].
    """

    ax1, ay1, ax2, ay2 = _to_bbox(box_a)
    bx1, by1, bx2, by2 = _to_bbox(box_b)

    inter_x1 = max(ax1, bx1)
    inter_y1 = max(ay1, by1)
    inter_x2 = min(ax2, bx2)
    inter_y2 = min(ay2, by2)

    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter_area = inter_w * inter_h

    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)

    union = area_a + area_b - inter_area
    if union <= 0.0:
        return 0.0

    return float(inter_area / union)


def _bbox_center(box: Iterable[float]) -> Tuple[float, float]:
    x1, y1, x2, y2 = _to_bbox(box)
    return (x1 + x2) / 2.0, (y1 + y2) / 2.0


def _bbox_diag(box: Iterable[float]) -> float:
    x1, y1, x2, y2 = _to_bbox(box)
    return math.hypot(x2 - x1, y2 - y1)


def _center_distance(a: Iterable[float], b: Iterable[float]) -> float:
    ax, ay = _bbox_center(a)
    bx, by = _bbox_center(b)
    return math.hypot(ax - bx, ay - by)


def compare_damages(
    before_detections: List[Detection],
    after_detections: List[Detection],
    *,
    iou_threshold: float = 0.30,
    center_dist_ratio: float = 0.25,
    min_confidence: Optional[float] = None,
) -> Dict[str, List[Detection]]:
    """Compare damages between "before" and "after" detections.

    Matching is same-class only. For each after detection we find the best unused
    before detection of the same class.

    A match is accepted when:
      - IoU >= iou_threshold
        OR
      - IoU < iou_threshold but center distance is small.

    The center-distance threshold is computed as:
        center_dist_ratio * max(diag(before_box), diag(after_box))

    Args:
        before_detections: detections before the event.
        after_detections: detections after the event.
        iou_threshold: IoU threshold for considering an existing damage.
        center_dist_ratio: fallback threshold as a fraction of bbox diagonal.
        min_confidence: if set, drops detections with confidence < min_confidence.

    Returns:
        {"new_damages": [...], "existing_damages": [...]} using AFTER detections.
    """

    def _conf_ok(det: Detection) -> bool:
        if min_confidence is None:
            return True
        try:
            return float(det.get("confidence", 0.0)) >= float(min_confidence)
        except Exception:
            return False

    before = [d for d in before_detections if _conf_ok(d)]
    after = [d for d in after_detections if _conf_ok(d)]

    used_before: set[int] = set()
    existing: List[Detection] = []
    new: List[Detection] = []

    # For stable behavior, consider higher-confidence after detections first.
    def _after_sort_key(det: Detection) -> float:
        try:
            return float(det.get("confidence", 0.0))
        except Exception:
            return 0.0

    after_sorted = sorted(after, key=_after_sort_key, reverse=True)

    for a_det in after_sorted:
        a_cls = a_det.get("class")
        a_box = a_det.get("bbox")
        if a_cls is None or a_box is None:
            new.append(a_det)
            continue

        best_idx: Optional[int] = None
        best_iou = -1.0
        best_dist = float("inf")

        for idx, b_det in enumerate(before):
            if idx in used_before:
                continue
            if b_det.get("class") != a_cls:
                continue
            b_box = b_det.get("bbox")
            if b_box is None:
                continue

            iou = bbox_iou(b_box, a_box)
            dist = _center_distance(b_box, a_box)

            # Prefer higher IoU; tie-break by smaller center distance.
            if (iou > best_iou) or (math.isclose(iou, best_iou) and dist < best_dist):
                best_iou = iou
                best_dist = dist
                best_idx = idx

        if best_idx is None:
            new.append(a_det)
            continue

        b_box = before[best_idx].get("bbox")
        diag = max(_bbox_diag(b_box), _bbox_diag(a_box)) if b_box is not None else _bbox_diag(a_box)
        center_thresh = float(center_dist_ratio) * float(diag)

        is_match = (best_iou >= float(iou_threshold)) or (
            best_iou < float(iou_threshold) and best_dist <= center_thresh
        )

        if is_match:
            used_before.add(best_idx)
            existing.append(a_det)
        else:
            new.append(a_det)

    return {"new_damages": new, "existing_damages": existing}
