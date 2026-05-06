# Client Portal - API Integration Guide

## Overview

This guide explains how the Client Portal integrates with the SwiftDrive Backend API for authentication, bookings, and vehicle inspections.

## API Client Setup

### Base Configuration
```javascript
// src/lib/api.js
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:6000/api';
```

### Request Interceptors
```javascript
- Automatically attaches JWT token from cookies
- Sets Authorization header: Bearer {token}
- Handles token expiration and redirects to login
```

### Response Interceptors
```javascript
- Catches 401 errors and clears auth
- Redirects to login on unauthorized access
- Transforms error responses for UI display
```

## API Endpoints Reference

### Authentication Endpoints

#### 1. Create/Update User Profile
```
POST /users/profile
Headers: Content-Type: application/json
Body: {
  "firebaseUid": "firebase_uid_string",
  "email": "user@example.com",
  "password": "securePassword123",
  "firstName": "John",
  "lastName": "Doe",
  "phone": "1234567890",
  "dateOfBirth": "1990-01-15",
  "address": {
    "city": "New York",
    "country": "USA"
  }
}

Response (201):
{
  "success": true,
  "message": "Profile created successfully",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "_id": "675a...",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      ...
    }
  }
}
```

**Usage in Portal:**
```javascript
const result = await loginUser(firebaseUid, userData);
```

#### 2. Get Profile by Firebase UID
```
GET /users/profile/firebase/:firebaseUid
Headers: No auth required (public)

Response (200):
{
  "success": true,
  "data": {
    "user": { ...user object... }
  }
}
```

#### 3. Get Current User Profile (Protected)
```
GET /users/me
Headers: Authorization: Bearer {token}

Response (200):
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "user": { ...full user object... }
  }
}
```

**Usage in Portal:**
```javascript
const result = await fetchUserProfile();
```

#### 4. Update User Profile (Protected)
```
PUT /users/profile
Headers: 
  - Authorization: Bearer {token}
  - Content-Type: application/json

Body: {
  "firstName": "John",
  "lastName": "Doe",
  "phone": "1234567890",
  "address": {
    "city": "Los Angeles",
    "country": "USA"
  }
}

Response (200):
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "user": { ...updated user object... }
  }
}
```

**Usage in Portal:**
```javascript
const result = await updateProfile(updateData);
```

#### 5. Update Driver License (Protected)
```
PUT /users/driver-license
Headers: 
  - Authorization: Bearer {token}
  - Content-Type: application/json

Body: {
  "number": "ABC123456",
  "expiryDate": "2025-12-31",
  "issuingCountry": "USA"
}

Response (200):
{
  "success": true,
  "message": "Driver license updated successfully",
  "data": {
    "user": {
      ...user object...,
      "driverLicense": {
        "number": "ABC123456",
        "expiryDate": "2025-12-31",
        "issuingCountry": "USA",
        "verified": false
      }
    }
  }
}
```

**Usage in Portal:**
```javascript
const result = await updateDriverLicense(licenseData);
```

### Booking Endpoints

#### 1. Get User Bookings (Protected)
```
GET /bookings?status=confirmed&page=1&limit=10
Headers: Authorization: Bearer {token}

Query Parameters:
- status: pending, confirmed, active, completed, cancelled
- page: page number (default: 1)
- limit: results per page (default: 10)

Response (200):
{
  "success": true,
  "data": {
    "bookings": [
      {
        "_id": "675a...",
        "startDate": "2025-12-15T10:00:00",
        "endDate": "2025-12-20T10:00:00",
        "totalPrice": 500,
        "status": "confirmed",
        "vehicle": {
          "_id": "675a...",
          "make": "Toyota",
          "model": "Camry",
          "location": { ...location... },
          "images": [ ...images... ]
        },
        ...
      }
    ],
    "pagination": {
      "total": 5,
      "pages": 1,
      "currentPage": 1
    }
  }
}
```

**Usage in Portal:**
```javascript
const result = await getBookings({ status: 'confirmed' });
```

#### 2. Get Single Booking (Protected)
```
GET /bookings/:id
Headers: Authorization: Bearer {token}

Response (200):
{
  "success": true,
  "data": {
    "_id": "675a...",
    "vehicle": { ...vehicle details... },
    "preRentalInspection": {
      "images": ["https://..."],
      "mileage": 15000,
      "fuelLevel": 100,
      "damages": [ ...detected damages... ],
      "inspectedAt": "2025-12-15T10:30:00"
    },
    "postRentalInspection": null,
    ...
  }
}
```

**Usage in Portal:**
```javascript
const result = await getBooking(bookingId);
```

#### 3. Cancel Booking (Protected)
```
PATCH /bookings/:id/cancel
Headers: 
  - Authorization: Bearer {token}
  - Content-Type: application/json

Body: {
  "reason": "Change of plans"
}

Response (200):
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": { ...updated booking... }
}
```

**Usage in Portal:**
```javascript
const result = await cancelBooking(bookingId, reason);
```

### Inspection Endpoints

#### 1. Submit Pre-Rental Inspection (Protected)
```
POST /damage-detection/inspections/:bookingId/pre-rental
Headers: 
  - Authorization: Bearer {token}
  - Content-Type: multipart/form-data

Body (FormData):
- mileage: number (current odometer reading)
- fuelLevel: number (0-100)
- notes: string (optional)
- images: File[] (1-10 images, max 5MB each)

Response (200):
{
  "success": true,
  "message": "Pre-rental inspection completed",
  "data": {
    "imagesUploaded": 3,
    "damagesDetected": 0,
    "damages": [ ...AI detected damages... ],
    "inspection": {
      "images": [
        "https://res.cloudinary.com/...",
        "https://res.cloudinary.com/..."
      ],
      "mileage": 15000,
      "fuelLevel": 100,
      "damages": [ ...damages... ],
      "inspectedAt": "2025-12-15T10:30:00"
    }
  }
}
```

**Usage in Portal:**
```javascript
const result = await submitPreRentalInspection(
  bookingId,
  { mileage: 15000, fuelLevel: 100, notes: '' },
  imageFiles
);
```

#### 2. Submit Post-Rental Inspection (Protected)
```
POST /damage-detection/inspections/:bookingId/post-rental
Headers: 
  - Authorization: Bearer {token}
  - Content-Type: multipart/form-data

Body: Same as pre-rental

Response (200):
{
  "success": true,
  "message": "Post-rental inspection completed",
  "data": {
    "imagesUploaded": 3,
    "damagesDetected": 2,
    "damages": [ ...detected damages... ],
    "comparison": {
      "newDamages": [
        {
          "type": "scratch",
          "severity": "minor",
          "location": "door_left",
          "estimatedCost": { "min": 100, "max": 300 }
        }
      ],
      "totalEstimatedCost": 300
    }
  }
}
```

**Usage in Portal:**
```javascript
const result = await submitPostRentalInspection(
  bookingId,
  { mileage: 15500, fuelLevel: 50, notes: '' },
  imageFiles
);
```

#### 3. Get Inspection Report (Protected)
```
GET /damage-detection/inspections/:bookingId
Headers: Authorization: Bearer {token}

Response (200):
{
  "success": true,
  "data": {
    "preRental": { ...pre-rental inspection... },
    "postRental": { ...post-rental inspection... },
    "comparison": { ...damage comparison... }
  }
}
```

## State Management Integration

### Auth Store
```javascript
// Automatically handles:
- Token storage in cookies
- User profile management
- Login/logout flows
- Profile updates
- Driver license updates
```

### Booking Store
```javascript
// Automatically handles:
- Fetch and cache bookings
- Submit inspections with multipart form data
- Upload progress tracking
- Error handling and notifications
```

## Error Handling

### Common Error Responses

#### 401 Unauthorized
```json
{
  "success": false,
  "message": "Not authorized to access this route"
}
// Automatically redirects to /login
```

#### 400 Bad Request
```json
{
  "success": false,
  "message": "Validation error",
  "errors": {
    "email": "Email is required",
    "password": "Password must be at least 8 characters"
  }
}
```

#### 404 Not Found
```json
{
  "success": false,
  "message": "Booking not found"
}
```

#### 500 Server Error
```json
{
  "success": false,
  "message": "Internal server error"
}
```

## Testing

### Using Postman Collection

1. **Login First**
   - Run "Service Provider Login" or "User Create Profile"
   - Copy token to collection variable

2. **Test Inspection Upload**
   - Select "Submit Pre-Rental Inspection"
   - Attach 2-3 test images
   - Send request
   - Verify response has image URLs

3. **View Results**
   - Run "Get Single Booking"
   - Verify inspection data in response

### Using Thunder Client

Similar to Postman - import the thunder collection and test endpoints.

### Manual Testing in Portal

1. **Login**
   - Navigate to /login
   - Sign up or login
   - Redirects to /dashboard

2. **View Bookings**
   - Click booking in sidebar
   - Verify booking details display

3. **Submit Inspection**
   - Select booking
   - Upload 2-5 images
   - Fill mileage and fuel level
   - Click "Submit Inspection"
   - Wait for upload confirmation

4. **Verify Upload**
   - Images display in dashboard
   - Can click to view full image
   - Can view inspection details

## Environment Variables

```
# .env.local
NEXT_PUBLIC_API_URL=http://localhost:6000/api
NEXT_PUBLIC_APP_NAME=SwiftDrive Client Portal
```

## Rate Limiting

- Auth endpoints: 5 requests per minute
- Other endpoints: 60 requests per minute
- Image upload: 10 requests per minute

## CORS Configuration

Backend CORS settings should allow:
- Origin: http://localhost:3000
- Methods: GET, POST, PUT, PATCH, DELETE
- Headers: Content-Type, Authorization
- Credentials: true (for cookies)

## Security Considerations

1. **JWT Token Storage**
   - Stored in httpOnly cookies
   - Not accessible from JavaScript
   - Automatically sent with requests

2. **HTTPS in Production**
   - Always use HTTPS
   - Set `secure: true` in cookie options
   - Enable `sameSite: Lax`

3. **CSRF Protection**
   - Implement CSRF tokens in production
   - Add to request headers if required

4. **File Upload Security**
   - Validate file types on frontend
   - Server validates file types
   - Max file size: 5MB
   - Max images: 10 per inspection

## Troubleshooting API Issues

### Token Not Working
1. Check if token is in cookies
2. Verify token hasn't expired (7 days)
3. Try logging out and back in
4. Clear browser cache

### Image Upload Fails
1. Check file size < 5MB
2. Verify file format (JPEG, PNG, GIF, WebP)
3. Check internet connection
4. Try with different image

### Booking Not Showing
1. Verify user is logged in
2. Check token is valid
3. Verify booking belongs to current user
4. Check API response in DevTools Network tab

### Server Connection Error
1. Verify backend is running on port 6000
2. Check .env.local has correct API URL
3. Verify CORS is configured
4. Check firewall/network settings

## Performance Tips

1. **Cache Bookings**
   - Fetched on page load
   - Refetch on manual refresh
   - Update after inspection submit

2. **Lazy Load Images**
   - Show thumbnails first
   - Load full images on demand
   - Use image CDN (Cloudinary)

3. **Debounce Requests**
   - Avoid multiple rapid requests
   - Implement request cancellation
   - Use proper error boundaries

## API Documentation References

- Backend API Docs: `swiftdrivebackend/README.md`
- Postman Collection: `swiftdrivebackend/tests/postman-collection.json`
- Damage Detection: `swiftdrivebackend/docs/FLOW.md`
