# Test Images Folder

Place your test vehicle images here for API testing.

## Recommended Images

- `car-front.jpg` - Front view of the vehicle
- `car-side.jpg` - Side view
- `car-rear.jpg` - Rear view
- `car-interior.jpg` - Interior/dashboard
- `car-seats.jpg` - Seating area

## Image Requirements

- **Format:** JPEG, JPG, PNG, GIF, or WebP
- **Max Size:** 5MB per image
- **Max Count:** 10 images per vehicle
- **Recommended Resolution:** 1920x1080 or higher

## Usage in Tests

Update the file paths in `api-tests.http`:

```http
Content-Disposition: form-data; name="images"; filename="car-front.jpg"
Content-Type: image/jpeg

< ./test-images/car-front.jpg
```

Or use absolute paths:
```http
< E:/FYP/backend/tests/test-images/car-front.jpg
```

## Note

This folder is for testing purposes only. In production, users will upload images through the frontend application.
