from __future__ import annotations

import base64
import os
import time
from typing import Any

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

try:  # optional: load .env so GEMINI_API_KEY etc. can live in a file
    from dotenv import load_dotenv

    load_dotenv()
except Exception:
    pass

from same_car_vision import (
    SameCarError,
    verify_same_car,
    verify_same_car_from_strings,
)
from compare import compare_damages
from decode_image import decode_image_bytes_to_bgr
from detector import get_model_state
from image_gates import run_image_gates
from same_car_verify import verify_same_vehicle_sets
from vehicle_detector import get_vehicle_model_state

APP_NAME = os.getenv("APP_NAME", "ai-fyp-damage-service")


def _env_flag(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


app = FastAPI(title=APP_NAME)


class DetectionIn(BaseModel):
    class_name: str = Field(alias="class")
    confidence: float
    bbox: list[float] = Field(min_length=4, max_length=4)

    class Config:
        populate_by_name = True


class CompareRequest(BaseModel):
    before_detections: list[DetectionIn] = Field(default_factory=list)
    after_detections: list[DetectionIn] = Field(default_factory=list)


class VerifySameVehicleRequest(BaseModel):
    before_images: list[str] = Field(default_factory=list)
    after_images: list[str] = Field(default_factory=list)


class VerifySameCarRequest(BaseModel):
    # Each image is an https URL, data URI, or raw base64 string.
    before_image: str
    after_image: str


def _reject_message(code: str | None) -> str:
    if not code:
        return "Image rejected."
    return {
        "blank_image": "Image appears blank or too uniform.",
        "too_blurry": "Image is too blurry to use.",
        "no_vehicle": "No vehicle detected in image.",
    }.get(code, "Image rejected.")


@app.on_event("startup")
def _startup() -> None:
    get_model_state().load()
    if os.getenv("VALIDATION_ENABLED", "true").lower() in ("1", "true", "yes"):
        try:
            get_vehicle_model_state().load()
        except Exception:
            # Logged on first request if needed
            pass


@app.get("/health")
def health() -> dict[str, Any]:
    state = get_model_state()
    vstate = get_vehicle_model_state()
    return {
        "ok": state.loaded,
        "model_loaded": state.loaded,
        "model_path": str(state.model_path),
        "device": state.device,
        "ultralytics_version": state.ultralytics_version,
        "vehicle_model_loaded": vstate.loaded,
        "vehicle_model_path": str(vstate.model_path),
    }


@app.post("/analyze")
async def analyze(
    image: UploadFile = File(...),
    reference_image: UploadFile | None = File(None),
) -> JSONResponse:
    """Run damage detection on ``image``.

    If ``reference_image`` is supplied (e.g. the pickup photo), the service
    first verifies — using the Gemini vision API — that both photos show the
    same physical car. A confirmed different vehicle is rejected with 422
    **before** YOLO runs. The identity result (when checked) is attached to the
    response under ``identity``.
    """
    state = get_model_state()
    if not state.loaded:
        state.load()

    content = await image.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty upload")

    img_bgr = decode_image_bytes_to_bgr(content)
    if img_bgr is None:
        raise HTTPException(status_code=400, detail="Invalid image file")

    validation = run_image_gates(img_bgr)
    if not validation.get("accepted", True):
        code = validation.get("reject_reason") or "rejected"
        raise HTTPException(
            status_code=422,
            detail={
                "code": code,
                "message": _reject_message(code),
                "validation": validation,
            },
        )

    # --- Same-car identity gate (runs BEFORE YOLO) --------------------------
    identity: dict[str, Any] | None = None
    if reference_image is not None and _env_flag("SAME_CAR_VERIFY_ENABLED", True):
        ref_bytes = await reference_image.read()
        if not ref_bytes:
            raise HTTPException(status_code=400, detail="Empty reference_image upload")
        try:
            identity = verify_same_car(ref_bytes, content)
        except SameCarError as exc:
            # Verification could not run (missing key, network, parse error).
            if _env_flag("SAME_CAR_FAIL_OPEN", True):
                identity = {"verdict": "uncertain", "checked": False, "error": str(exc)}
            else:
                raise HTTPException(
                    status_code=503,
                    detail={"code": "identity_check_unavailable", "message": str(exc)},
                ) from exc
        else:
            identity = {**identity, "checked": True}
            reject_uncertain = _env_flag("SAME_CAR_REJECT_UNCERTAIN", False)
            if identity["verdict"] == "different" or (
                reject_uncertain and identity["verdict"] == "uncertain"
            ):
                raise HTTPException(
                    status_code=422,
                    detail={
                        "code": "different_vehicle",
                        "message": identity.get("reason")
                        or "The returned photo does not appear to be the same vehicle.",
                        "identity": identity,
                    },
                )

    t0 = time.perf_counter()
    detections, annotated_bgr = state.predict(img_bgr)
    inference_ms = (time.perf_counter() - t0) * 1000.0

    ok, png = cv2.imencode(".png", annotated_bgr)
    if not ok:
        raise HTTPException(status_code=500, detail="Failed to encode annotated image")

    annotated_b64 = base64.b64encode(png.tobytes()).decode("utf-8")

    out_validation = {
        "accepted": True,
        "reject_reason": None,
        "blank_score": validation.get("blank_score"),
        "laplacian_variance": validation.get("laplacian_variance"),
        "vehicle_found": validation.get("vehicle_found"),
        "vehicle_best_class": validation.get("vehicle_best_class"),
        "vehicle_confidence": validation.get("vehicle_confidence"),
    }

    return JSONResponse(
        {
            "validation": out_validation,
            "identity": identity,
            "detections": detections,
            "annotated_image": annotated_b64,
            "inference_ms": round(inference_ms, 2),
        }
    )


@app.post("/compare")
def compare(req: CompareRequest) -> JSONResponse:
    before = [d.model_dump(by_alias=True) for d in req.before_detections]
    after = [d.model_dump(by_alias=True) for d in req.after_detections]

    result = compare_damages(before, after)

    new_damages = result.get("new_damages", [])
    existing_damages = result.get("existing_damages", [])

    payload = {
        "new_damages": new_damages,
        "existing_damages": existing_damages,
        "summary": {
            "total_before": len(before),
            "total_after": len(after),
            "new_count": len(new_damages),
        },
    }

    return JSONResponse(payload)


@app.post("/verify-same-vehicle")
def verify_same_vehicle(req: VerifySameVehicleRequest) -> JSONResponse:
    if not req.before_images or not req.after_images:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "missing_images",
                "message": "before_images and after_images must be non-empty lists.",
            },
        )
    result = verify_same_vehicle_sets(req.before_images, req.after_images)
    return JSONResponse(result)


@app.post("/verify-same-car")
def verify_same_car_endpoint(req: VerifySameCarRequest) -> JSONResponse:
    """Gemini-vision same-car check for a single before/after pair.

    Each image may be an https URL, a data URI, or a raw base64 string.
    """
    try:
        result = verify_same_car_from_strings(req.before_image, req.after_image)
    except SameCarError as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "identity_check_unavailable", "message": str(exc)},
        ) from exc
    return JSONResponse(result)
