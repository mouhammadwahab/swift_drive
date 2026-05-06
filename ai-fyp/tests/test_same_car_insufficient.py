"""Same-vehicle path when no embeddings can be built (no network)."""

from __future__ import annotations

from same_car_verify import verify_same_vehicle_sets


def test_empty_sets_uncertain() -> None:
    r = verify_same_vehicle_sets([], [])
    assert r["verdict"] == "uncertain"
    assert r["same_car_score"] is None


def test_only_invalid_strings() -> None:
    r = verify_same_vehicle_sets(["not-valid-base64!!!"], ["also-bad"])
    assert r["verdict"] == "uncertain"
    assert r["same_car_score"] is None
    assert any("decode_failed" in w for w in r.get("warnings", []))
