# Vehicle Image Upload Testing Guide

## Overview
Vehicle creation now supports uploading images during the initial vehicle listing using `multipart/form-data`.

## Features
- Upload up to **10 images** during vehicle creation
- Images are uploaded to **Cloudinary** automatically
- First image is set as **primary** by default
- Supports: **JPEG, JPG, PNG, GIF, WebP**
- Maximum file size: **5MB per image**

---

## Testing Methods

### 1. Postman (Recommended)

#### Option A: With Images
1. Open the **"03 - Vehicle Management"** folder
2. Select **"Add Vehicle (with Images)"** request
3. In the **Body** tab (form-data mode):
   - All text fields are pre-filled
   - Scroll to the **`images`** fields at the bottom
   - Click **"Select Files"** and choose 1-10 vehicle images
4. Click **Send**

#### Option B: Without Images (JSON)
1. Select **"Add Vehicle (JSON Only)"** request
2. Send as-is (no file selection needed)
3. Add images later using the **"Add Vehicle Images"** endpoint

### 2. Thunder Client / REST Client (VS Code)

The `api-tests.http` file includes both formats:

#### With Images (Test #11)
```http
POST {{baseUrl}}/api/service-providers/vehicles
Authorization: Bearer {{token}}
Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW

------WebKitFormBoundary7MA4YWxkTrZu0gW
Content-Disposition: form-data; name="make"

Toyota
...
------WebKitFormBoundary7MA4YWxkTrZu0gW
Content-Disposition: form-data; name="images"; filename="car-front.jpg"
Content-Type: image/jpeg

< ./test-images/car-front.jpg
------WebKitFormBoundary7MA4YWxkTrZu0gW--
```

**Note:** Place test images in `tests/test-images/` folder or update the path.

#### Without Images (Test #11b)
```http
POST {{baseUrl}}/api/service-providers/vehicles
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "make": "Honda",
  "model": "Accord",
  ...
}
```

### 3. cURL Example

```bash
curl -X POST http://localhost:6000/api/service-providers/vehicles \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "make=Toyota" \
  -F "model=Camry" \
  -F "year=2023" \
  -F "category=sedan" \
  -F "color=Silver" \
  -F "registrationNumber=ABC-1234" \
  -F "vinNumber=1HGBH41JXMN109186" \
  -F "specifications[transmission]=automatic" \
  -F "specifications[fuelType]=petrol" \
  -F "specifications[seatingCapacity]=5" \
  -F "specifications[mileage]=15" \
  -F "pricing[perDay]=50" \
  -F "pricing[securityDeposit]=500" \
  -F "location[city]=New York" \
  -F "location[country]=USA" \
  -F "condition[currentMileage]=15000" \
  -F "insurance[expiryDate]=2026-12-31" \
  -F "images=@/path/to/car-front.jpg" \
  -F "images=@/path/to/car-side.jpg"
```

---

## Response Format

### Success Response
```json
{
  "success": true,
  "message": "Vehicle added successfully. Pending admin approval.",
  "data": {
    "vehicle": {
      "_id": "675a1234567890abcdef1234",
      "make": "Toyota",
      "model": "Camry",
      "registrationNumber": "ABC-1234",
      "images": [
        {
          "url": "https://res.cloudinary.com/.../car-front.jpg",
          "isPrimary": true,
          "uploadedAt": "2024-12-12T10:30:00.000Z",
          "_id": "675a1234567890abcdef5678"
        },
        {
          "url": "https://res.cloudinary.com/.../car-side.jpg",
          "isPrimary": false,
          "uploadedAt": "2024-12-12T10:30:01.000Z",
          "_id": "675a1234567890abcdef5679"
        }
      ],
      "approvalStatus": "pending",
      ...
    },
    "imagesUploaded": 2
  }
}
```

### Partial Success (Vehicle created, image upload failed)
```json
{
  "success": true,
  "message": "Vehicle added successfully. Pending admin approval.",
  "data": {
    "vehicle": {
      "_id": "675a1234567890abcdef1234",
      "make": "Toyota",
      "images": [],
      ...
    },
    "imagesUploaded": 0
  }
}
```
*Note: Images can be added later using the "Add Vehicle Images" endpoint*

---

## Form Data Field Format

### Simple Fields
```
make=Toyota
model=Camry
year=2023
```

### Nested Objects (use bracket notation)
```
specifications[transmission]=automatic
pricing[perDay]=50
location[city]=New York
```

### Arrays (use `[]` suffix)
```
features[]=ac
features[]=gps
features[]=bluetooth
```

### Files (images)
```
images=@/path/to/image1.jpg
images=@/path/to/image2.jpg
```

---

## Cloudinary Configuration

Images are automatically uploaded to Cloudinary with:
- **Folder structure:** `swiftdrive/vehicles/{vehicleId}/`
- **Transformations:** Optimized for web delivery
- **Public ID format:** `vehicle_{vehicleId}_{timestamp}`

### Required Environment Variables
```env
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

---

## Error Handling

### File Size Limit Exceeded
```json
{
  "success": false,
  "message": "File size too large. Maximum size is 5MB"
}
```

### Invalid File Type
```json
{
  "success": false,
  "message": "Only image files are allowed (jpeg, jpg, png, gif, webp)"
}
```

### Too Many Files
```json
{
  "success": false,
  "message": "Too many files uploaded. Maximum is 10 images"
}
```

---

## Tips

1. **Testing in Postman:**
   - Use the form-data version for realistic testing
   - Select actual image files from your computer
   - Images are instantly uploaded to Cloudinary

2. **Testing in Thunder Client:**
   - Create a `tests/test-images/` folder
   - Add sample car images (front, side, interior, etc.)
   - Update file paths in the HTTP file

3. **Testing without Images:**
   - Use the JSON-only version (Test #11b)
   - Add images later using POST `/vehicles/:id/images`

4. **Image Best Practices:**
   - Use high-quality images (1920x1080 or higher)
   - Include multiple angles: front, side, interior, dashboard
   - First image should be the most attractive (becomes primary)
   - Compress images before upload to stay under 5MB

---

## Additional Image Operations

After creating a vehicle, you can:

### Add More Images
```http
POST /api/service-providers/vehicles/:id/images
Content-Type: multipart/form-data

images: [file1, file2, ...]
```

### Delete an Image
```http
DELETE /api/service-providers/vehicles/:id/images/:imageId
```

### Set Primary Image
Update the vehicle and manually set `isPrimary: true` on the desired image.

---

## Troubleshooting

**Issue:** Images not uploading in REST Client  
**Solution:** Ensure file paths are correct and files exist. Use absolute paths if needed.

**Issue:** "Network Error" in Postman  
**Solution:** Check if Cloudinary credentials are set in `.env` file.

**Issue:** Images upload but vehicle creation fails  
**Solution:** Check required fields. Vehicle must have valid data before image upload.

**Issue:** Cloudinary upload timeout  
**Solution:** Check internet connection and Cloudinary service status. Large images may take time.

---

## Testing Workflow

1. **Login as Service Provider** (Test #2)
2. **Create Vehicle with Images** (Test #11)
3. **Verify Response** - Check `imagesUploaded` count
4. **Get Vehicle Details** (Test #16) - Verify image URLs
5. **Test Image URLs** - Open Cloudinary URLs in browser

---

## Quick Start

```bash
# 1. Start the server
npm run dev

# 2. Login as service provider
# Use Postman Test #2

# 3. Create vehicle with images
# Use Postman Test #11 (with images)

# 4. Verify images uploaded
# Check response data.imagesUploaded
```

**Happy Testing! 🚗📸**
