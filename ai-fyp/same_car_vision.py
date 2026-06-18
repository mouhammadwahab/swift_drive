"""Same-car identity verification using the Google Gemini vision API (free tier).

Compares two vehicle photos and decides whether they show the **same physical
car**, matching on license plate, color, make/model, and body shape. This is
used as a gate *before* YOLO damage detection so a pre-/post-rental inspection
cannot be spoofed by photographing a different (undamaged) vehicle.

Backend: Google Gemini (``gemini-2.0-flash`` by default) over plain HTTP — no
SDK required, only ``requests``. Get a free API key at
https://aistudio.google.com/ and set ``GEMINI_API_KEY``.
"""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any

import requests

try:  # optional: load .env so GEMINI_API_KEY can live in a file
    from dotenv import load_dotenv

    load_dotenv()
except Exception:  # python-dotenv not installed — rely on real env vars
    pass


DEFAULT_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
METHOD_VERSION = "gemini_vision_same_car_v1"
_TIMEOUT = float(os.getenv("SAME_CAR_TIMEOUT", "30"))
_GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

SYSTEM_PROMPT = (
    "You are a vehicle-identity verification expert for a car-rental damage "
    "inspection system. You are given two photographs: a REFERENCE photo (taken "
    "at pickup) and a CANDIDATE photo (taken at return). Decide whether both "
    "photos show the SAME physical car.\n\n"
    "Compare these attributes, in order of importance:\n"
    "1. License plate text (strongest signal when readable).\n"
    "2. Body color.\n"
    "3. Make / model.\n"
    "4. Body shape / type (sedan, SUV, hatchback, pickup, etc.).\n\n"
    "Rules:\n"
    "- If the readable license plates clearly differ, it is a DIFFERENT car, "
    "even if color and model match.\n"
    "- If plates are unreadable, decide from color + make/model + body shape.\n"
    "- New damage (dents, scratches, dirt) does NOT make it a different car — "
    "ignore damage when judging identity.\n"
    "- Be conservative: if you genuinely cannot tell, return verdict "
    '"uncertain" rather than guessing.\n\n'
    "Respond with ONLY a single JSON object matching exactly this shape:\n"
    "{\n"
    '  "same_car": boolean,\n'
    '  "verdict": "same" | "different" | "uncertain",\n'
    '  "confidence": number between 0 and 1,\n'
    '  "reason": short human-readable explanation,\n'
    '  "attributes": {\n'
    '    "license_plate_match": "match" | "mismatch" | "unreadable",\n'
    '    "color_match": "match" | "mismatch" | "uncertain",\n'
    '    "make_model_match": "match" | "mismatch" | "uncertain",\n'
    '    "body_shape_match": "match" | "mismatch" | "uncertain",\n'
    '    "reference_plate": string (best read of the reference plate, or ""),\n'
    '    "candidate_plate": string (best read of the candidate plate, or "")\n'
    "  }\n"
    "}"
)


class SameCarError(RuntimeError):
    """Raised when the same-car check cannot be performed (config/network/parse)."""


def _media_type(data: bytes) -> str:
    """Best-effort image MIME sniff from magic bytes; defaults to JPEG."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return "image/jpeg"


def _resolve_to_bytes(s: str) -> bytes | None:
    """Resolve a URL, data URI, or raw base64 string to image bytes."""
    t = (s or "").strip()
    if not t:
        return None
    low = t.lower()
    if low.startswith("http://") or low.startswith("https://"):
        try:
            r = requests.get(t, timeout=20)
            r.raise_for_status()
            return r.content
        except Exception:
            return None
    if t.startswith("data:"):  # data:image/png;base64,XXXX
        t = t.split(",", 1)[1] if "," in t else ""
    try:
        return base64.b64decode(t, validate=False)
    except Exception:
        return None


def _parse_verdict(text: str) -> dict[str, Any]:
    """Parse the model's reply into a dict, tolerating stray prose/markdown."""
    text = (text or "").strip()
    # Strip ```json ... ``` fences if the model added them.
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\n?", "", text)
        text = re.sub(r"\n?```$", "", text).strip()
    try:
        return json.loads(text)
    except Exception:
        pass
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception as exc:
            raise SameCarError(f"could not parse model JSON: {exc}") from exc
    raise SameCarError("model did not return JSON")


def _call_gemini(
    model: str,
    api_key: str,
    reference_image: bytes,
    candidate_image: bytes,
) -> str:
    """Call the Gemini generateContent endpoint and return the raw reply text."""
    body = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": "REFERENCE photo (taken at pickup):"},
                    {
                        "inline_data": {
                            "mime_type": _media_type(reference_image),
                            "data": base64.b64encode(reference_image).decode("utf-8"),
                        }
                    },
                    {"text": "CANDIDATE photo (taken at return):"},
                    {
                        "inline_data": {
                            "mime_type": _media_type(candidate_image),
                            "data": base64.b64encode(candidate_image).decode("utf-8"),
                        }
                    },
                    {
                        "text": "Do these two photos show the same physical car? "
                        "Reply with only the JSON object described."
                    },
                ],
            }
        ],
        # Force JSON output and deterministic-ish results.
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0},
    }

    url = _GEMINI_URL.format(model=model)
    try:
        resp = requests.post(
            url,
            params={"key": api_key},
            json=body,
            timeout=_TIMEOUT,
            headers={"Content-Type": "application/json"},
        )
    except requests.RequestException as exc:
        raise SameCarError(f"Gemini request failed (network): {exc}") from exc

    if resp.status_code != 200:
        # Surface a short, useful message (rate limit, bad key, etc.).
        detail = resp.text[:300]
        raise SameCarError(f"Gemini API error {resp.status_code}: {detail}")

    try:
        data = resp.json()
    except Exception as exc:
        raise SameCarError(f"Gemini returned non-JSON: {exc}") from exc

    # Safety blocks / empty candidates show up here.
    candidates = data.get("candidates") or []
    if not candidates:
        feedback = data.get("promptFeedback")
        raise SameCarError(f"Gemini returned no candidates (feedback={feedback})")

    parts = (candidates[0].get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts)
    if not text:
        raise SameCarError("Gemini returned an empty response")
    return text


def verify_same_car(
    reference_image: bytes,
    candidate_image: bytes,
    *,
    model: str | None = None,
    api_key: str | None = None,
) -> dict[str, Any]:
    """Verify two car photos show the same vehicle using Gemini vision.

    Args:
        reference_image: Raw bytes of the pickup/reference photo.
        candidate_image: Raw bytes of the return/candidate photo.
        model: Override the Gemini model (defaults to ``GEMINI_MODEL``).
        api_key: Override the API key (defaults to ``GEMINI_API_KEY`` /
            ``GOOGLE_API_KEY``).

    Returns:
        A dict with ``same_car`` (bool), ``verdict``
        (``same`` | ``different`` | ``uncertain``), ``confidence``, ``reason``,
        ``attributes`` (per-attribute breakdown), ``model`` and
        ``method_version``.

    Raises:
        SameCarError: if the key is missing, an image is empty, or the API
            call / response parsing fails.
    """
    model = model or DEFAULT_MODEL
    key = api_key or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        raise SameCarError("GEMINI_API_KEY is not set")
    if not reference_image or not candidate_image:
        raise SameCarError("both reference and candidate images are required")

    text = _call_gemini(model, key, reference_image, candidate_image)
    data = _parse_verdict(text)

    # Normalize / harden the result so downstream callers can trust the shape.
    verdict = str(data.get("verdict", "uncertain")).lower()
    if verdict not in ("same", "different", "uncertain"):
        verdict = "uncertain"
    same_car = bool(data.get("same_car", verdict == "same"))
    try:
        confidence = float(data.get("confidence", 0.0))
    except (TypeError, ValueError):
        confidence = 0.0

    return {
        "same_car": same_car,
        "verdict": verdict,
        "confidence": round(max(0.0, min(1.0, confidence)), 4),
        "reason": str(data.get("reason", "")),
        "attributes": data.get("attributes", {}),
        "model": model,
        "method_version": METHOD_VERSION,
    }


def verify_same_car_from_strings(
    before_image: str,
    after_image: str,
    **kwargs: Any,
) -> dict[str, Any]:
    """Same as :func:`verify_same_car`, but each image is a URL or base64 string.

    Raises:
        SameCarError: if either image cannot be resolved to bytes.
    """
    ref = _resolve_to_bytes(before_image)
    cand = _resolve_to_bytes(after_image)
    if ref is None or cand is None:
        raise SameCarError("could not decode before_image and/or after_image")
    return verify_same_car(ref, cand, **kwargs)
