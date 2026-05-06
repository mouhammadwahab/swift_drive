from __future__ import annotations

import base64
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS

# Ensure imports work whether launched from repo root or ai-fyp/
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from compare import compare_damages  # noqa: E402
from decode_image import decode_image_bytes_to_bgr  # noqa: E402
from detector import get_model_state  # noqa: E402
from image_gates import run_image_gates  # noqa: E402
from report import generate_report  # noqa: E402
from same_car_verify import verify_same_vehicle_sets  # noqa: E402
from vehicle_detector import get_vehicle_model_state  # noqa: E402


def create_app() -> Flask:
    app = Flask(__name__)
    CORS(app)

    # Load model once globally (startup)
    state = get_model_state()
    state.load()
    if os.getenv("VALIDATION_ENABLED", "true").lower() in ("1", "true", "yes"):
        try:
            get_vehicle_model_state().load()
        except Exception:
            pass

    @app.get("/health")
    def health() -> Any:
        s = get_model_state()
        v = get_vehicle_model_state()
        return jsonify(
            {
                "ok": bool(s.loaded),
                "model_loaded": bool(s.loaded),
                "model_path": str(s.model_path),
                "device": s.device,
                "ultralytics_version": s.ultralytics_version,
                "vehicle_model_loaded": bool(v.loaded),
                "vehicle_model_path": str(v.model_path),
            }
        )

    @app.post("/analyze")
    def analyze() -> Any:
        if "image" not in request.files:
            return jsonify({"error": "Missing multipart field: image"}), 400

        file = request.files["image"]
        data = file.read()
        if not data:
            return jsonify({"error": "Empty upload"}), 400

        img_bgr = decode_image_bytes_to_bgr(data)
        if img_bgr is None:
            return jsonify({"error": "Invalid image file"}), 400

        validation = run_image_gates(img_bgr)
        if not validation.get("accepted", True):
            code = validation.get("reject_reason") or "rejected"
            msg = {
                "blank_image": "Image appears blank or too uniform.",
                "too_blurry": "Image is too blurry to use.",
                "no_vehicle": "No vehicle detected in image.",
            }.get(code, "Image rejected.")
            return jsonify({"code": code, "message": msg, "validation": validation}), 422

        s = get_model_state()
        if not s.loaded:
            s.load()

        t0 = time.perf_counter()
        detections, annotated_bgr = s.predict(img_bgr)
        inference_ms = (time.perf_counter() - t0) * 1000.0

        ok, png = cv2.imencode(".png", annotated_bgr)
        if not ok:
            return jsonify({"error": "Failed to encode annotated image"}), 500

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

        return jsonify(
            {
                "validation": out_validation,
                "detections": detections,
                "annotated_image": annotated_b64,
                "inference_ms": round(inference_ms, 2),
            }
        )

    @app.post("/compare")
    def compare() -> Any:
        payload = request.get_json(silent=True) or {}
        before = payload.get("before_detections", []) or []
        after = payload.get("after_detections", []) or []

        if not isinstance(before, list) or not isinstance(after, list):
            return (
                jsonify({"error": "before_detections and after_detections must be lists"}),
                400,
            )

        result = compare_damages(before, after)
        new_damages = result.get("new_damages", [])
        existing_damages = result.get("existing_damages", [])

        return jsonify(
            {
                "new_damages": new_damages,
                "existing_damages": existing_damages,
                "summary": {
                    "total_before": len(before),
                    "total_after": len(after),
                    "new_count": len(new_damages),
                },
            }
        )

    @app.post("/verify-same-vehicle")
    def verify_same_vehicle() -> Any:
        payload = request.get_json(silent=True) or {}
        before = payload.get("before_images") or []
        after = payload.get("after_images") or []
        if not isinstance(before, list) or not isinstance(after, list):
            return (
                jsonify(
                    {
                        "code": "missing_images",
                        "message": "before_images and after_images must be lists.",
                    }
                ),
                400,
            )
        if not before or not after:
            return (
                jsonify(
                    {
                        "code": "missing_images",
                        "message": "before_images and after_images must be non-empty lists.",
                    }
                ),
                400,
            )
        result = verify_same_vehicle_sets(before, after)
        return jsonify(result)

    @app.post("/report")
    def report() -> Any:
        payload = request.get_json(silent=True) or {}

        before_image_path = payload.get("before_image_path")
        after_image_path = payload.get("after_image_path")
        annotated_image_path = payload.get("annotated_image_path")

        if not before_image_path or not after_image_path or not annotated_image_path:
            return (
                jsonify(
                    {
                        "error": "before_image_path, after_image_path, annotated_image_path are required"
                    }
                ),
                400,
            )

        new_damages = payload.get("new_damages", []) or []
        existing_damages = payload.get("existing_damages", []) or []
        output_pdf_path = payload.get("output_pdf_path")

        try:
            pdf_path = generate_report(
                before_image_path,
                after_image_path,
                annotated_image_path,
                new_damages,
                existing_damages,
                output_pdf_path,
            )
        except Exception as exc:
            return jsonify({"error": "Failed to generate report", "detail": str(exc)}), 500

        # Return PDF as binary for Node.js integration (Buffer).
        return send_file(
            pdf_path,
            mimetype="application/pdf",
            as_attachment=True,
            download_name="car_damage_inspection_report.pdf",
        )

    return app


app = create_app()


if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "5001"))
    # threaded=True enables concurrent requests in dev mode.
    app.run(host=host, port=port, threaded=True)
