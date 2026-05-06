# ai-fyp FastAPI Damage Detection Service

This service loads an Ultralytics YOLO model once at startup (`model/best.pt`) for **damage** detection, a COCO YOLO (`yolov8n.pt` by default) for **vehicle presence / cropping**, and ImageNet **ResNet18** embeddings for **same-vehicle** set comparison. It exposes:

- `GET /health`
- `POST /analyze` — gates + damage inference
- `POST /compare` — detection list diff
- `POST /verify-same-vehicle` — pre vs post photo sets (JSON URLs or base64)

## Setup

From `ai-fyp/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Run

```powershell
python -m uvicorn app:app --app-dir . --host 0.0.0.0 --port 5001
```

If you run it from the repo root (`e:\FYP`) instead of `ai-fyp/`, use:

```powershell
python -m uvicorn app:app --app-dir ai-fyp --host 0.0.0.0 --port 5001
```

## Flask API (alternative)

If you prefer Flask instead of FastAPI, run:

```powershell
E:/FYP/.venv/Scripts/python.exe ai-fyp/flask_app.py
```

### Flask endpoints

- `POST /analyze` (multipart form-data, field `image`)
- `POST /compare` (JSON: `before_detections`, `after_detections`)
- `POST /verify-same-vehicle` (JSON: `before_images`, `after_images` — list of URL strings or base64)
- `POST /report` (JSON: image paths + damages lists) -> returns `application/pdf`

## Endpoints

### GET /health

Returns damage model status, device, and `vehicle_model_loaded` / `vehicle_model_path`.

### POST /analyze

Multipart form-data with field `image`.

JPEG/PNG bytes are decoded with **Pillow + EXIF orientation** when possible (matches how phone galleries show the shot), then BGR for OpenCV/YOLO.

Runs **before** damage inference:

1. Optional blank / blur heuristics (variance + Laplacian).
2. COCO vehicle detection (`car`, `truck`, `bus`, `motorcycle`) with minimum box area.

If validation fails, responds **422** with JSON body:

**FastAPI:** `{"detail": {"code": "blank_image"|"too_blurry"|"no_vehicle", "message": "...", "validation": {...}}}`

**Flask:** `{"code": "...", "message": "...", "validation": {...}}` (no `detail` wrapper)

Success **200** response:

```json
{
  "validation": {
    "accepted": true,
    "reject_reason": null,
    "blank_score": 123.4,
    "laplacian_variance": 45.2,
    "vehicle_found": true,
    "vehicle_best_class": "car",
    "vehicle_confidence": 0.91
  },
  "detections": [{"class": "dent", "confidence": 0.83, "bbox": [x1,y1,x2,y2]}],
  "annotated_image": "<base64 PNG>",
  "inference_ms": 12.34
}
```

### POST /verify-same-vehicle

JSON body:

```json
{
  "before_images": ["https://...", "data:image/jpeg;base64,..."],
  "after_images": ["https://..."]
}
```

Each entry may be an `https` URL or a raw base64 string (image bytes). The service crops the largest COCO vehicle per image, embeds with ResNet18, compares **centroid** cosine similarity between sets, and returns:

```json
{
  "same_car_score": 0.7123,
  "verdict": "likely_same",
  "method_version": "resnet18_imagenet_centroid_v1",
  "before_embeddings_count": 2,
  "after_embeddings_count": 2,
  "warnings": [],
  "thresholds": {"high": 0.72, "low": 0.52}
}
```

`verdict` is one of `likely_same`, `uncertain`, `likely_different`. If not enough decodable images, `same_car_score` may be `null` and `verdict` is `uncertain`.

### POST /compare

Compares two detection lists (before/after) and returns new vs existing damages.

Request:

```json
{
  "before_detections": [{"class": "dent", "confidence": 0.83, "bbox": [x1,y1,x2,y2]}],
  "after_detections": [{"class": "dent", "confidence": 0.90, "bbox": [x1,y1,x2,y2]}]
}
```

Response:

```json
{
  "new_damages": [],
  "existing_damages": [],
  "summary": {"total_before": 0, "total_after": 0, "new_count": 0}
}
```

## Env vars

### Damage model

- `MODEL_PATH` (default: `model/best.pt`)
- `DEVICE` (default: auto `cuda` if available else `cpu`)
- `IMG_SIZE` (default: 640)
- `CONF` (default: 0.25)
- `IOU` (default: 0.45)

### Image gates (`/analyze`)

- `VALIDATION_ENABLED` (default: `true`) — set `false` to skip blank/blur/vehicle checks (damage-only).
- `BLANK_VARIANCE_MIN` (default: `18.0`) — reject if grayscale variance below this (too uniform).
- `BLUR_LAPLACIAN_MIN` (default: `8.0`) — reject if Laplacian variance below this (too blurry).

### COCO vehicle model

- `VEHICLE_MODEL_PATH` (default: `yolov8n.pt` — may download on first use)
- `VEHICLE_IMG_SIZE` (default: 640)
- `VEHICLE_CONF` (default: 0.25)
- `VEHICLE_IOU` (default: 0.45)
- `VEHICLE_MIN_AREA_RATIO` (default: 0.02) — min bbox area / image area
- If no box passes, a **second pass** uses lower confidence and area (tunable):
  - `VEHICLE_RETRY_CONF_MULT` (default: 0.55) and `VEHICLE_RETRY_CONF_FLOOR` (default: 0.15)
  - `VEHICLE_RETRY_AREA_MULT` (default: 0.45) and `VEHICLE_RETRY_AREA_FLOOR` (default: 0.008)

### Same-vehicle thresholds

- `SAME_CAR_HIGH_THRESHOLD` (default: 0.72) — score ≥ this → `likely_same`
- `SAME_CAR_LOW_THRESHOLD` (default: 0.52) — score ≤ this → `likely_different`; between → `uncertain`

## Tests

```powershell
cd ai-fyp
pip install pytest
python -m pytest tests -q
```
