# SwiftDrive Backend API

> A comprehensive car rental marketplace platform with AI-based damage detection, built with Node.js, Express, and MongoDB.

## 📋 Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
  - [General Endpoints](#general-endpoints)
  - [Service Provider Authentication](#service-provider-authentication)
  - [Vehicle Management](#vehicle-management)
  - [Customer Bookings](#customer-bookings)
  - [Provider Booking Management](#provider-booking-management)
- [Database Models](#database-models)
- [Security Features](#security-features)
- [Rate Limiting](#rate-limiting)
- [Error Handling](#error-handling)

---

## 🎯 Overview

SwiftDrive is a Final Year Project (FYP) that connects car rental service providers with customers through a comprehensive marketplace platform. The system includes features like vehicle management, booking flow, real-time chat, AI-based damage detection, and review systems.

### Customer mobile app: Firebase vs MongoDB

For **customers** using the Flutter app, **Firebase is for authentication only** (Firebase Auth / Google Sign-In). The app sends the Firebase UID (and basic identity fields) to this API; the **canonical user profile and all business data** are stored in **MongoDB** and accessed with **JWTs** issued by this backend. The backend may use **Firebase Admin** optionally for **FCM push delivery**; notification **records** still live in MongoDB.

## 🛠️ Tech Stack

- **Runtime:** Node.js v22.12.0
- **Framework:** Express.js v5.2.1
- **Database:** MongoDB with Mongoose ODM v9.0.1
- **Authentication:** JWT (jsonwebtoken v9.0.3)
- **Password Hashing:** bcryptjs v3.0.3
- **File Upload:** Multer v2.0.2
- **Cloud Storage:** Cloudinary v2.8.0
- **Security:** Helmet, CORS, express-mongo-sanitize, xss-clean, hpp
- **Rate Limiting:** express-rate-limit v8.2.1
- **Logging:** Morgan v1.10.1
- **Compression:** compression v1.8.1

## ✨ Features

- ✅ Service Provider Authentication & Management
- ✅ Vehicle CRUD with Image Upload (Cloudinary)
- ✅ Advanced Search, Filtering & Pagination
- ✅ Booking System (Customer & Provider flows)
- ✅ Real-time Availability Checking
- ✅ Payment Processing with Security Deposits
- ✅ AI-Based Damage Detection (Schema ready)
- ✅ Review & Rating System (Schema ready)
- ✅ Chat/Messaging System (Schema ready)
- ✅ Multi-channel Notifications (Schema ready)
- ✅ Comprehensive Security Middleware
- ✅ Rate Limiting & DDoS Protection
- ✅ Request Logging & Monitoring

## 📁 Project Structure

```
backend/
├── server.js                 # Entry point
├── app.js                    # Express app configuration
├── package.json              # Dependencies
├── .env                      # Environment variables
├── .gitignore               # Git ignore rules
└── src/
    ├── config/
    │   ├── database.js       # MongoDB connection
    │   └── cloudinary.js     # Cloudinary service
    ├── middlewares/
    │   ├── auth.js           # JWT authentication & authorization
    │   └── upload.js         # Multer file upload config
    ├── models/
    │   ├── User.js           # Customer model
    │   ├── Owner.js          # Car rental owner model
    │   ├── Admin.js          # Admin model
    │   ├── ServiceProvider.js # Marketplace provider model
    │   ├── Vehicle.js        # Vehicle/car model
    │   ├── Booking.js        # Rental booking model
    │   ├── Payment.js        # Payment transaction model
    │   ├── DamageReport.js   # AI damage detection model
    │   ├── Review.js         # Vehicle/owner reviews
    │   ├── ProviderReview.js # Provider reviews
    │   ├── Notification.js   # Multi-channel notifications
    │   ├── Conversation.js   # Chat conversations
    │   ├── Message.js        # Chat messages
    │   └── index.js          # Model exports
    ├── controllers/
    │   ├── admin/
    │   │   ├── adminAuth.controller.js       # Admin auth logic
    │   │   ├── admin.controller.js           # Admin service-provider management
    │   │   └── analytics.controller.js       # Admin sales analytics
    │   ├── serviceProviderAuth.controller.js  # Provider auth logic
    │   ├── vehicle.controller.js              # Vehicle CRUD logic
    │   ├── booking.controller.js              # Customer booking logic
    │   └── providerBooking.controller.js      # Provider booking logic
    └── routes/
      ├── admin/
      │   ├── adminAuth.routes.js            # Admin auth routes
      │   └── admin.routes.js                # Admin routes (verification + analytics)
        ├── serviceProviderAuth.routes.js      # Provider auth routes
        ├── vehicle.routes.js                  # Vehicle routes
        ├── booking.routes.js                  # Customer booking routes
        └── providerBooking.routes.js          # Provider booking routes
```

## 🚀 Installation

### Prerequisites

- Node.js v22.x or higher
- MongoDB v6.x or higher
- Cloudinary account

### Steps

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start MongoDB**
   ```bash
   # Make sure MongoDB is running on localhost:27017
   mongod
   ```

5. **Run the application**
   ```bash
   # Development mode with auto-reload
   npm run dev

   # Production mode
   npm start
   ```

The server will start on `http://localhost:6000`

## 🔐 Environment Variables

Create a `.env` file in the root directory:

```env
# Server Configuration
PORT=6000
NODE_ENV=development

# Database
MONGO_URI=mongodb://127.0.0.1:27017/Swfitdrive

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
JWT_EXPIRE=30d

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# CORS Configuration
CORS_ORIGIN=*
```

---

## 📡 API Endpoints

### General Endpoints

#### Health Check
```http
GET /
```
**Description:** API information and status  
**Authentication:** None  
**Response:**
```json
{
  "success": true,
  "message": "SwiftDrive API - Server is running",
  "version": "1.0.0",
  "timestamp": "2025-12-11T10:30:00.000Z"
}
```

#### Server Health
```http
GET /health
```
**Description:** Server health check  
**Authentication:** None  
**Response:**
```json
{
  "status": "OK",
  "timestamp": "2025-12-11T10:30:00.000Z",
  "uptime": 3600.5
}
```

---

### Service Provider Authentication

Base URL: `/api/service-providers`

#### 1. Sign Up
```http
POST /api/service-providers/signup
```
**Description:** Register a new service provider  
**Authentication:** None  
**Rate Limit:** 5 requests per 15 minutes  
**Request Body:**
```json
{
  "businessName": "Premium Car Rentals",
  "email": "provider@example.com",
  "password": "SecurePass123!",
  "phone": "+1234567890",
  "address": {
    "street": "123 Main St",
    "city": "New York",
    "state": "NY",
    "zipCode": "10001",
    "country": "USA"
  },
  "businessRegistrationNumber": "BR123456",
  "taxId": "TAX789012"
}
```
**Response (201 Created):**
```json
{
  "success": true,
  "message": "Service provider registered successfully. Verification pending.",
  "data": {
    "provider": {
      "id": "provider_id",
      "businessName": "Premium Car Rentals",
      "email": "provider@example.com",
      "isVerified": false
    },
    "token": "jwt_token_here"
  }
}
```

#### 2. Login
```http
POST /api/service-providers/login
```
**Description:** Authenticate service provider  
**Authentication:** None  
**Rate Limit:** 5 requests per 15 minutes  
**Request Body:**
```json
{
  "email": "provider@example.com",
  "password": "SecurePass123!"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "provider": {
      "id": "provider_id",
      "businessName": "Premium Car Rentals",
      "email": "provider@example.com",
      "isVerified": true
    },
    "token": "jwt_token_here"
  }
}
```

#### 3. Logout
```http
POST /api/service-providers/logout
```
**Description:** Logout service provider  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Logout successful"
}
```

#### 4. Get Profile
```http
GET /api/service-providers/profile
```
**Description:** Get provider profile with vehicles  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "provider_id",
    "businessName": "Premium Car Rentals",
    "email": "provider@example.com",
    "phone": "+1234567890",
    "isVerified": true,
    "rating": 4.5,
    "totalReviews": 120,
    "vehicles": [...],
    "createdAt": "2025-01-01T00:00:00.000Z"
  }
}
```

#### 5. Update Profile
```http
PUT /api/service-providers/profile
```
**Description:** Update provider information  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "businessName": "Updated Car Rentals",
  "phone": "+1234567890",
  "address": {
    "street": "456 New St",
    "city": "Los Angeles",
    "state": "CA",
    "zipCode": "90001",
    "country": "USA"
  },
  "businessHours": {
    "monday": { "open": "09:00", "close": "18:00" },
    "tuesday": { "open": "09:00", "close": "18:00" }
  }
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": { ...updated_provider }
}
```

#### 6. Change Password
```http
PUT /api/service-providers/change-password
```
**Description:** Change provider password  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewPass456!"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Password changed successfully"
}
```

#### 7. Update Bank Details
```http
PUT /api/service-providers/bank-details
```
**Description:** Update banking information  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "accountHolderName": "Premium Car Rentals Inc",
  "accountNumber": "1234567890",
  "bankName": "Chase Bank",
  "routingNumber": "021000021",
  "accountType": "business"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Bank details updated successfully"
}
```

#### 8. Get Dashboard
```http
GET /api/service-providers/dashboard
```
**Description:** Provider dashboard with statistics  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalVehicles": 15,
    "activeBookings": 8,
    "totalRevenue": 45000,
    "averageRating": 4.5,
    "recentBookings": [...],
    "monthlyStats": {...}
  }
}
```

---

### User Authentication & Profile Management

Base URL: `/api/users`

**Firebase Integration:** This API is designed for mobile apps using Firebase Authentication.

#### Authentication Flow:
1. User authenticates via Firebase on mobile app
2. Mobile app sends Firebase UID + user details to backend
3. Backend creates/retrieves profile and issues JWT
4. JWT is used for all subsequent API calls

#### 1. Create or Update Profile
```http
POST /api/users/profile
```
**Description:** Create or update user profile using Firebase UID  
**Authentication:** None (requires Firebase UID)  
**Request Body:**
```json
{
  "firebaseUid": "firebase_user_unique_id",
  "email": "user@example.com",
  "firstName": "John",
  "lastName": "Doe",
  "phone": "1234567890",
  "dateOfBirth": "1990-01-01",
  "address": {
    "street": "123 Main St",
    "city": "Karachi",
    "state": "Sindh",
    "country": "Pakistan",
    "zipCode": "75500"
  },
  "profilePicture": "https://example.com/photo.jpg"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Profile created successfully",
  "data": {
    "token": "jwt_token_here",
    "user": {
      "_id": "user_id",
      "firebaseUid": "firebase_user_unique_id",
      "firstName": "John",
      "lastName": "Doe",
      "email": "user@example.com",
      "phone": "1234567890",
      "role": "customer",
      "isVerified": true,
      "profilePicture": "https://example.com/photo.jpg",
      "createdAt": "2024-12-11T10:00:00.000Z"
    }
  }
}
```

#### 2. Get Profile by Firebase UID
```http
GET /api/users/profile/firebase/:firebaseUid
```
**Description:** Check if profile exists for Firebase user  
**Authentication:** None  
**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "user_id",
      "firebaseUid": "firebase_user_unique_id",
      "firstName": "John",
      "lastName": "Doe",
      "email": "user@example.com",
      "bookingHistory": [...]
    }
  }
}
```

#### 3. Get Current User Profile
```http
GET /api/users/me
```
**Description:** Get authenticated user's profile  
**Authentication:** Bearer token required  
**Headers:**
```
Authorization: Bearer <jwt_token>
```
**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "user_id",
      "firstName": "John",
      "lastName": "Doe",
      "email": "user@example.com",
      "phone": "1234567890",
      "dateOfBirth": "1990-01-01",
      "address": {...},
      "profilePicture": "https://...",
      "driverLicense": {
        "number": "DL123456",
        "expiryDate": "2025-12-31",
        "verified": false
      },
      "bookingHistory": [
        {
          "bookingId": {
            "bookingNumber": "BK-20241211-12345",
            "status": "completed",
            "vehicle": {...}
          }
        }
      ],
      "notifications": {
        "email": true,
        "sms": true,
        "push": true
      }
    }
  }
}
```

#### 4. Update Profile
```http
PUT /api/users/profile
```
**Description:** Update user profile details  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "firstName": "John",
  "lastName": "Smith",
  "phone": "9876543210",
  "address": {
    "city": "Lahore",
    "country": "Pakistan"
  },
  "notifications": {
    "email": true,
    "sms": false,
    "push": true
  }
}
```
**Response:**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "user": {...}
  }
}
```

#### 5. Update Driver's License
```http
PUT /api/users/driver-license
```
**Description:** Add or update driver's license information  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "number": "DL123456789",
  "expiryDate": "2025-12-31",
  "issuingCountry": "Pakistan"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Driver license updated successfully. Pending verification.",
  "data": {
    "user": {
      "driverLicense": {
        "number": "DL123456789",
        "expiryDate": "2025-12-31",
        "issuingCountry": "Pakistan",
        "verified": false
      }
    }
  }
}
```

#### 6. Get User Statistics
```http
GET /api/users/statistics
```
**Description:** Get user booking statistics  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "data": {
    "stats": {
      "totalBookings": 15,
      "completedBookings": 10,
      "activeBookings": 2,
      "cancelledBookings": 3,
      "memberSince": "2024-01-15T10:00:00.000Z",
      "isDriverLicenseVerified": false
    }
  }
}
```

#### 7. Delete Account
```http
DELETE /api/users/account
```
**Description:** Deactivate user account  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "message": "Account deactivated successfully"
}
```

---

### User Bookings

Base URL: `/api/users/bookings`

All routes require customer authentication.

#### 1. Create Booking
```http
POST /api/users/bookings
```
**Description:** Create a new vehicle booking  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "vehicleId": "vehicle_object_id",
  "startDate": "2024-12-20",
  "endDate": "2024-12-25",
  "pickup": {
    "location": "Airport Terminal 1, Karachi",
    "date": "2024-12-20",
    "time": "10:00 AM"
  },
  "return": {
    "location": "Airport Terminal 1, Karachi",
    "date": "2024-12-25",
    "time": "10:00 AM"
  },
  "paymentMethod": "card",
  "notes": "Need child seat"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Booking created successfully. Waiting for owner confirmation.",
  "data": {
    "booking": {
      "_id": "booking_id",
      "bookingNumber": "BK-20241211-12345",
      "customer": "user_id",
      "vehicle": {
        "make": "Toyota",
        "model": "Corolla",
        "year": 2023,
        "images": [...]
      },
      "owner": {
        "firstName": "Owner",
        "lastName": "Name",
        "phone": "+1234567890"
      },
      "startDate": "2024-12-20",
      "endDate": "2024-12-25",
      "status": "pending",
      "pricing": {
        "dailyRate": 5000,
        "numberOfDays": 5,
        "subtotal": 25000,
        "tax": 3750,
        "serviceFee": 1250,
        "securityDeposit": 10000,
        "total": 40000,
        "currency": "PKR"
      },
      "pickup": {...},
      "return": {...},
      "payment": {
        "status": "pending",
        "method": "card"
      }
    }
  }
}
```

#### 2. Get All Bookings
```http
GET /api/users/bookings?status=active&page=1&limit=10
```
**Description:** Get user's booking history with filters  
**Authentication:** Bearer token required  
**Query Parameters:**
- `status` (optional): Filter by status (pending, confirmed, active, completed, cancelled)
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 10)

**Response:**
```json
{
  "success": true,
  "count": 5,
  "total": 15,
  "page": 1,
  "pages": 2,
  "data": {
    "bookings": [
      {
        "bookingNumber": "BK-20241211-12345",
        "status": "active",
        "vehicle": {...},
        "owner": {...},
        "startDate": "2024-12-20",
        "endDate": "2024-12-25",
        "pricing": {...}
      }
    ]
  }
}
```

#### 3. Get Single Booking
```http
GET /api/users/bookings/:id
```
**Description:** Get detailed booking information  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "data": {
    "booking": {
      "bookingNumber": "BK-20241211-12345",
      "status": "active",
      "vehicle": {...},
      "owner": {...},
      "startDate": "2024-12-20",
      "endDate": "2024-12-25",
      "pricing": {...},
      "pickup": {...},
      "return": {...},
      "payment": {...}
    }
  }
}
```

#### 4. Cancel Booking
```http
PUT /api/users/bookings/:id/cancel
```
**Description:** Cancel a booking  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "cancellationReason": "Change of plans"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "booking": {
      "status": "cancelled",
      "cancellation": {
        "cancelledBy": "customer",
        "reason": "Change of plans",
        "cancelledAt": "2024-12-11T12:00:00.000Z",
        "refundAmount": 40000
      }
    }
  }
}
```

#### 5. Get Booking Statistics
```http
GET /api/users/bookings/statistics
```
**Description:** Get user's booking statistics  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "data": {
    "totalBookings": 15,
    "byStatus": [
      { "_id": "completed", "count": 10, "totalSpent": 150000 },
      { "_id": "active", "count": 2, "totalSpent": 30000 },
      { "_id": "cancelled", "count": 3, "totalSpent": 0 }
    ],
    "summary": {
      "active": 2,
      "completed": 10,
      "cancelled": 3,
      "pending": 0
    }
  }
}
```

#### 6. Update Payment Status (Testing)
```http
PUT /api/users/bookings/:id/payment
```
**Description:** Update payment status (for testing - will be replaced by payment gateway)  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "paymentMethod": "card",
  "transactionId": "TXN123456789"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Payment updated successfully",
  "data": {
    "booking": {
      "status": "confirmed",
      "payment": {
        "status": "paid",
        "method": "card",
        "transactionId": "TXN123456789",
        "paidAt": "2024-12-11T12:00:00.000Z"
      }
    }
  }
}
```

---

### Admin Authentication

Base URL: `/api/admin/auth`

#### 1. Admin Login
```http
POST /api/admin/auth/login
```
**Description:** Admin authentication  
**Authentication:** None  
**Rate Limit:** 5 requests per 15 minutes  
**Request Body:**
```json
{
  "email": "admin@swiftdrive.com",
  "password": "Admin123!@#"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "admin": {
      "id": "admin_id_here",
      "name": "Super Admin",
      "email": "admin@swiftdrive.com",
      "role": "admin",
      "adminLevel": 1
    },
    "token": "jwt_token_here"
  }
}
```

#### 2. Get Admin Profile
```http
GET /api/admin/auth/profile
```
**Description:** Get logged-in admin details  
**Authentication:** Required (Bearer Token - Admin)

#### 3. Admin Logout
```http
POST /api/admin/auth/logout
```
**Description:** Logout admin  
**Authentication:** Required (Bearer Token - Admin)

---

### Admin - Service Provider Management

Base URL: `/api/admin/service-providers`

All routes require Admin authentication.

#### 1. Get All Service Providers
```http
GET /api/admin/service-providers
```
**Description:** Get all service providers with filters  
**Authentication:** Required (Admin)  
**Query Parameters:**
- `page` (number) - Page number (default: 1)
- `limit` (number) - Items per page (default: 20)
- `verificationStatus` (string) - Filter by status: `pending`, `verified`, `rejected`, `suspended`
- `businessType` (string) - Filter by type: `rental_agency`, `independent_owner`, etc.
- `isActive` (boolean) - Filter by active status
- `search` (string) - Search by company name or email
- `sortBy` (string) - Sort field
- `sortOrder` (string) - `asc` or `desc`

**Response (200 OK):**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 48,
    "itemsPerPage": 10,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

#### 2. Get Service Provider by ID
```http
GET /api/admin/service-providers/:id
```
**Description:** Get detailed information about a service provider  
**Authentication:** Required (Admin)

#### 3. Verify Service Provider
```http
PUT /api/admin/service-providers/:id/verify
```
**Description:** Approve/verify a service provider account  
**Authentication:** Required (Admin)  
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Service provider verified successfully",
  "data": {
    "id": "provider_id",
    "companyName": "Premium Car Rentals",
    "email": "provider@test.com",
    "verificationStatus": "verified",
    "verifiedAt": "2025-12-11T10:30:00.000Z",
    "verifiedBy": "Admin Name"
  }
}
```

#### 4. Reject Service Provider
```http
PUT /api/admin/service-providers/:id/reject
```
**Description:** Reject service provider verification  
**Authentication:** Required (Admin)  
**Request Body:**
```json
{
  "reason": "Incomplete business documentation. Please provide valid business license."
}
```

#### 5. Suspend Service Provider
```http
PUT /api/admin/service-providers/:id/suspend
```
**Description:** Suspend a service provider account  
**Authentication:** Required (Admin)  
**Request Body:**
```json
{
  "reason": "Multiple customer complaints and policy violations."
}
```

#### 6. Reactivate Service Provider
```http
PUT /api/admin/service-providers/:id/reactivate
```
**Description:** Reactivate a suspended service provider  
**Authentication:** Required (Admin)

#### 7. Get Verification Statistics
```http
GET /api/admin/service-providers/statistics/verification
```
**Description:** Get statistics about service provider verifications  
**Authentication:** Required (Admin)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "total": 50,
    "active": 45,
    "suspended": 2,
    "byStatus": {
      "pending": 12,
      "under_review": 3,
      "verified": 33,
      "rejected": 2,
      "suspended": 0
    }
  }
}
```

---

### Vehicle Management

Base URL: `/api/service-providers/vehicles`

All routes require Service Provider authentication.

#### 1. Add Vehicle (with Images)
```http
POST /api/service-providers/vehicles
```
**Description:** Add a new vehicle to fleet with optional image upload  
**Authentication:** Required (Bearer Token) + Verified Provider  
**Content-Type:** `multipart/form-data` (for images) OR `application/json` (without images)

**Option A: With Images (Form-Data)**
```http
POST /api/service-providers/vehicles
Content-Type: multipart/form-data

Form Fields:
- make: Toyota
- model: Camry
- year: 2023
- category: sedan
- color: Silver
- registrationNumber: ABC-1234
- vinNumber: 1HGBH41JXMN109186
- specifications[transmission]: automatic
- specifications[fuelType]: petrol
- specifications[seatingCapacity]: 5
- specifications[mileage]: 15
- pricing[perDay]: 50
- pricing[perWeek]: 300
- pricing[perMonth]: 1000
- pricing[securityDeposit]: 500
- location[city]: New York
- location[country]: USA
- condition[currentMileage]: 15000
- insurance[expiryDate]: 2026-12-31
- images: [file1.jpg, file2.jpg, ...] (max 10 images, 5MB each)
```

**Option B: Without Images (JSON)**
```json
{
  "make": "Toyota",
  "model": "Camry",
  "year": 2023,
  "category": "sedan",
  "color": "Silver",
  "registrationNumber": "ABC-1234",
  "vinNumber": "1HGBH41JXMN109186",
  "specifications": {
    "transmission": "automatic",
    "fuelType": "petrol",
    "seatingCapacity": 5,
    "mileage": 15,
    "engineCapacity": "2.5L",
    "horsepower": 203,
    "doors": 4
  },
  "features": ["ac", "gps", "bluetooth", "usb"],
  "pricing": {
    "perDay": 50,
    "perWeek": 300,
    "perMonth": 1000,
    "currency": "USD",
    "securityDeposit": 500
  },
  "location": {
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "zipCode": "10001"
  },
  "condition": {
    "overall": "excellent",
    "currentMileage": 15000
  },
  "insurance": {
    "provider": "State Farm",
    "policyNumber": "POL123456",
    "expiryDate": "2026-12-31"
  }
}
```

**Response (201 Created):**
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
          "url": "https://res.cloudinary.com/.../image1.jpg",
          "isPrimary": true,
          "uploadedAt": "2024-12-12T10:30:00.000Z"
        }
      ],
      "approvalStatus": "pending",
      ...
    },
    "imagesUploaded": 1
  }
}
```

**Image Upload Details:**
- Supports: JPEG, JPG, PNG, GIF, WebP
- Max file size: 5MB per image
- Max images: 10 per vehicle
- Images uploaded to Cloudinary automatically
- First image becomes primary by default
- See [IMAGE-UPLOAD-GUIDE.md](tests/IMAGE-UPLOAD-GUIDE.md) for detailed testing instructions
```

#### 2. Get All Vehicles
```http
GET /api/service-providers/vehicles
```
**Description:** Get all vehicles with pagination and filtering  
**Authentication:** Required (Bearer Token)  
**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 10, max: 50)
- `status` (string): available, rented, maintenance, inactive
- `category` (string): sedan, suv, truck, van, luxury, sports, electric
- `make` (string): Vehicle manufacturer
- `model` (string): Vehicle model
- `year` (number): Manufacturing year
- `minPrice` (number): Minimum price per day
- `maxPrice` (number): Maximum price per day
- `search` (string): Search in make, model, description
- `sortBy` (string): Field to sort by (default: createdAt)
- `sortOrder` (string): asc or desc (default: desc)

**Example:**
```http
GET /api/service-providers/vehicles?page=1&limit=10&status=available&category=sedan&sortBy=pricePerDay&sortOrder=asc
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "vehicles": [...],
    "pagination": {
      "total": 45,
      "page": 1,
      "pages": 5,
      "limit": 10
    }
  }
}
```

#### 3. Get Vehicle by ID
```http
GET /api/service-providers/vehicles/:id
```
**Description:** Get detailed vehicle information  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "vehicle_id",
    "make": "Toyota",
    "model": "Camry",
    "status": "available",
    "pricePerDay": 50,
    "images": [...],
    "rating": 4.7,
    "totalBookings": 25
  }
}
```

#### 4. Update Vehicle
```http
PUT /api/service-providers/vehicles/:id
```
**Description:** Update vehicle information  
**Authentication:** Required (Bearer Token)  
**Request Body:** (Any vehicle fields to update)
```json
{
  "pricePerDay": 55,
  "pricePerWeek": 330,
  "description": "Updated description",
  "features": ["GPS", "Bluetooth", "Backup Camera", "Sunroof"]
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Vehicle updated successfully",
  "data": { ...updated_vehicle }
}
```

#### 5. Delete Vehicle
```http
DELETE /api/service-providers/vehicles/:id
```
**Description:** Soft delete a vehicle  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Vehicle deleted successfully"
}
```

#### 6. Update Availability
```http
PATCH /api/service-providers/vehicles/:id/availability
```
**Description:** Update vehicle availability status  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "status": "maintenance"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Vehicle availability updated",
  "data": { ...vehicle }
}
```

#### 7. Update Pricing
```http
PATCH /api/service-providers/vehicles/:id/pricing
```
**Description:** Update vehicle pricing  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "pricePerDay": 60,
  "pricePerWeek": 360,
  "pricePerMonth": 1200,
  "securityDeposit": 500
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Pricing updated successfully",
  "data": { ...vehicle }
}
```

#### 8. Add Images
```http
POST /api/service-providers/vehicles/:id/images
```
**Description:** Upload vehicle images  
**Authentication:** Required (Bearer Token)  
**Content-Type:** multipart/form-data  
**Request Body:**
- `images`: Array of image files (max 10, max 5MB each)

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Images uploaded successfully",
  "data": {
    "images": [
      {
        "url": "cloudinary_url",
        "publicId": "cloudinary_public_id",
        "thumbnail": "thumbnail_url",
        "isPrimary": true
      }
    ]
  }
}
```

#### 9. Delete Image
```http
DELETE /api/service-providers/vehicles/:id/images/:imageId
```
**Description:** Delete a vehicle image  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Image deleted successfully"
}
```

#### 10. Get Vehicle Statistics
```http
GET /api/service-providers/vehicles/:id/statistics
```
**Description:** Get vehicle performance statistics  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalBookings": 25,
    "totalRevenue": 5000,
    "averageRating": 4.7,
    "utilizationRate": 75.5,
    "monthlyStats": {...}
  }
}
```

#### 11. Get Fleet Summary
```http
GET /api/service-providers/vehicles/summary
```
**Description:** Get aggregated fleet statistics  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalVehicles": 15,
    "byStatus": {
      "available": 10,
      "rented": 3,
      "maintenance": 2
    },
    "byCategory": {
      "sedan": 6,
      "suv": 5,
      "luxury": 4
    },
    "totalRevenue": 45000,
    "averageUtilization": 68.5
  }
}
```

---

### Customer Bookings

Base URL: `/api/bookings`

#### 1. Check Availability
```http
POST /api/bookings/check-availability
```
**Description:** Check vehicle availability and calculate pricing  
**Authentication:** None  
**Request Body:**
```json
{
  "vehicleId": "vehicle_id",
  "pickupDate": "2025-12-20T10:00:00.000Z",
  "returnDate": "2025-12-25T10:00:00.000Z"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "available": true,
    "vehicle": {...},
    "pricing": {
      "days": 5,
      "basePrice": 250,
      "tax": 25,
      "serviceFee": 12.5,
      "totalPrice": 287.5,
      "securityDeposit": 500
    }
  }
}
```

#### 2. Create Booking
```http
POST /api/bookings
```
**Description:** Create a new booking  
**Authentication:** Required (Bearer Token) + Customer Role  
**Request Body:**
```json
{
  "vehicleId": "vehicle_id",
  "pickupDate": "2025-12-20T10:00:00.000Z",
  "returnDate": "2025-12-25T10:00:00.000Z",
  "pickupLocation": {
    "address": "123 Pickup St",
    "city": "New York",
    "coordinates": [-74.006, 40.7128]
  },
  "returnLocation": {
    "address": "456 Return St",
    "city": "New York",
    "coordinates": [-74.006, 40.7128]
  },
  "paymentMethod": "credit_card"
}
```
**Response (201 Created):**
```json
{
  "success": true,
  "message": "Booking created successfully",
  "data": {
    "booking": {
      "bookingNumber": "BK-20251211-ABC123",
      "status": "pending",
      "totalPrice": 287.5,
      "pickupDate": "2025-12-20T10:00:00.000Z",
      "returnDate": "2025-12-25T10:00:00.000Z"
    }
  }
}
```

#### 3. Get Customer Bookings
```http
GET /api/bookings
```
**Description:** Get all bookings for logged-in customer  
**Authentication:** Required (Bearer Token) + Customer Role  
**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 10)
- `status` (string): pending, confirmed, active, completed, cancelled

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "bookings": [...],
    "pagination": {
      "total": 12,
      "page": 1,
      "pages": 2,
      "limit": 10
    }
  }
}
```

#### 4. Get Booking by ID
```http
GET /api/bookings/:id
```
**Description:** Get detailed booking information  
**Authentication:** Required (Bearer Token) + Customer Role  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "bookingNumber": "BK-20251211-ABC123",
    "status": "confirmed",
    "vehicle": {...},
    "provider": {...},
    "pricing": {...},
    "pickupDate": "2025-12-20T10:00:00.000Z",
    "returnDate": "2025-12-25T10:00:00.000Z"
  }
}
```

#### 5. Get Booking Summary
```http
GET /api/bookings/:id/summary
```
**Description:** Get booking summary for receipt/invoice  
**Authentication:** Required (Bearer Token) + Customer Role  
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "bookingNumber": "BK-20251211-ABC123",
    "customer": {...},
    "vehicle": {...},
    "dates": {...},
    "pricing": {
      "subtotal": 250,
      "tax": 25,
      "serviceFee": 12.5,
      "total": 287.5
    },
    "payment": {...}
  }
}
```

#### 6. Cancel Booking
```http
PATCH /api/bookings/:id/cancel
```
**Description:** Cancel a booking with refund calculation  
**Authentication:** Required (Bearer Token) + Customer Role  
**Request Body:**
```json
{
  "reason": "Change of plans"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "refundAmount": 287.5,
    "refundPercentage": 100,
    "cancellationPolicy": "Full refund (7+ days before pickup)"
  }
}
```

---

### Provider Booking Management

Base URL: `/api/service-providers/bookings`

All routes require Service Provider authentication.

#### 1. Get Provider Bookings
```http
GET /api/service-providers/bookings
```
**Description:** Get all bookings for provider's vehicles  
**Authentication:** Required (Bearer Token)  
**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 10)
- `status` (string): pending, confirmed, active, completed, cancelled
- `vehicleId` (string): Filter by specific vehicle
- `startDate` (date): Filter bookings after date
- `endDate` (date): Filter bookings before date

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "bookings": [...],
    "pagination": {
      "total": 45,
      "page": 1,
      "pages": 5,
      "limit": 10
    }
  }
}
```

#### 2. Confirm Booking
```http
PATCH /api/service-providers/bookings/:id/confirm
```
**Description:** Confirm a pending booking  
**Authentication:** Required (Bearer Token)  
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking confirmed successfully",
  "data": { ...booking }
}
```

#### 3. Reject Booking
```http
PATCH /api/service-providers/bookings/:id/reject
```
**Description:** Reject a pending booking with full refund  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "reason": "Vehicle not available for requested dates"
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking rejected and refund processed",
  "data": { ...booking }
}
```

#### 4. Start Booking
```http
PATCH /api/service-providers/bookings/:id/start
```
**Description:** Mark booking as active (vehicle picked up)  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "pickupInspection": {
    "fuelLevel": 100,
    "mileage": 15000,
    "condition": "Excellent",
    "images": ["image_url_1", "image_url_2"],
    "notes": "No visible damages"
  }
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking started successfully",
  "data": { ...booking }
}
```

#### 5. Complete Booking
```http
PATCH /api/service-providers/bookings/:id/complete
```
**Description:** Mark booking as completed (vehicle returned)  
**Authentication:** Required (Bearer Token)  
**Request Body:**
```json
{
  "returnInspection": {
    "fuelLevel": 80,
    "mileage": 15500,
    "condition": "Good",
    "images": ["image_url_1", "image_url_2"],
    "damages": [],
    "notes": "Minor scratch on rear bumper"
  }
}
```
**Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking completed successfully",
  "data": { ...booking }
}
```

#### 6. Get Booking Statistics
```http
GET /api/service-providers/bookings/statistics
```
**Description:** Get aggregated booking statistics  
**Authentication:** Required (Bearer Token)  
**Query Parameters:**
- `startDate` (date): Statistics from date
- `endDate` (date): Statistics to date

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "totalBookings": 120,
    "byStatus": {
      "pending": 5,
      "confirmed": 10,
      "active": 8,
      "completed": 95,
      "cancelled": 2
    },
    "totalRevenue": 45000,
    "averageBookingValue": 375,
    "topVehicles": [...],
    "monthlyTrends": [...]
  }
}
```

---

## 🗄️ Database Models

### User (Customer)
- Personal information & authentication
- Driver's license details
- Payment methods
- Booking history
- Notifications & preferences

### Owner (Car Rental Owner)
- Business information
- Fleet management
- Bank details for payouts
- Verification status
- Performance metrics

### Admin
- System administration
- User management permissions
- Activity logs
- Login history

### ServiceProvider (Marketplace Provider)
- Business registration & verification
- Fleet management
- Bank details
- Business hours & services
- Subscription plans
- Performance metrics

### Vehicle
- Specifications (make, model, year, etc.)
- Pricing (daily, weekly, monthly)
- Location & availability
- Images with Cloudinary integration
- Insurance details
- Ratings & reviews

### Booking
- Customer & vehicle relationship
- Date & time management
- Pickup & return inspections
- Pricing breakdown
- Payment processing
- Status tracking (pending → confirmed → active → completed/cancelled)

### Payment
- Transaction records
- Refund management
- Security deposits
- Payout tracking
- Payment gateway integration ready

### DamageReport
- AI-based damage detection
- Damage assessment with images
- Severity levels & cost estimation
- Verification & dispute handling

### Review
- Vehicle & owner reviews
- Multiple rating categories
- Helpfulness voting
- Response from providers

### ProviderReview
- Provider-specific reviews
- Pros & cons
- Recommendation flag
- Auto-rating updates

### Notification
- Multi-channel (Email, SMS, Push, In-App)
- Template-based
- TTL index for auto-deletion
- Read status tracking

### Conversation & Message
- Real-time chat system
- Participant management
- Message reactions
- Read receipts
- Media support

---

## 🔒 Security Features

### Implemented Security Measures

1. **Helmet.js** - Sets secure HTTP headers
2. **CORS** - Configurable Cross-Origin Resource Sharing
3. **express-mongo-sanitize** - Prevents NoSQL injection attacks
4. **xss-clean** - Sanitizes user input to prevent XSS attacks
5. **hpp** - Protects against HTTP Parameter Pollution
6. **JWT Authentication** - Secure token-based authentication
7. **bcryptjs** - Password hashing with salt rounds
8. **Input Validation** - Request body validation
9. **Compression** - Response compression for performance
10. **Morgan Logging** - Request/response logging

---

## ⚡ Rate Limiting

### General API Rate Limit
- **Window:** 15 minutes
- **Max Requests:** 100 per IP
- **Applied to:** All `/api/*` routes

### Authentication Rate Limit
- **Window:** 15 minutes
- **Max Requests:** 5 per IP
- **Applied to:** Login & Signup endpoints
- **Feature:** Skip successful requests (only counts failures)

---

## 🚨 Error Handling

### Global Error Handler

The API uses a comprehensive error handling system:

1. **Mongoose Validation Errors** - Returns field-specific validation messages
2. **Mongoose Duplicate Key Errors** - Returns user-friendly duplicate field messages
3. **Mongoose Cast Errors** - Returns invalid ID/field format messages
4. **JWT Errors** - Returns invalid/expired token messages
5. **Multer Errors** - Returns file upload error messages
6. **Generic Errors** - Returns standardized error responses

### Error Response Format

```json
{
  "success": false,
  "error": "Error message here",
  "statusCode": 400
}
```

### Common Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `429` - Too Many Requests
- `500` - Internal Server Error

---

## 📝 Response Format

### Success Response
```json
{
  "success": true,
  "message": "Optional success message",
  "data": { ...response_data }
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error description",
  "statusCode": 400
}
```

### Paginated Response
```json
{
  "success": true,
  "data": {
    "items": [...],
    "pagination": {
      "total": 45,
      "page": 1,
      "pages": 5,
      "limit": 10
    }
  }
}
```

---

## 🧪 Testing the API

### Using cURL

```bash
# Health check
curl http://localhost:6000/health

# Service Provider Signup
curl -X POST http://localhost:6000/api/service-providers/signup \
  -H "Content-Type: application/json" \
  -d '{
    "businessName": "Test Rentals",
    "email": "test@example.com",
    "password": "Test123!",
    "phone": "+1234567890"
  }'

# Login
curl -X POST http://localhost:6000/api/service-providers/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test123!"
  }'

# Get Profile (with authentication)
curl http://localhost:6000/api/service-providers/profile \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Using Postman

1. Import the collection (if available)
2. Set environment variables:
   - `base_url`: `http://localhost:6000`
   - `token`: Your JWT token after login
3. Test endpoints with proper authentication headers

---

## 🔄 Development Workflow

### Starting Development

```bash
# Install dependencies
npm install

# Start development server with auto-reload
npm run dev

# Start production server
npm start
```

### Database Setup

```bash
# Make sure MongoDB is running
mongod

# The application will automatically create the database
# Database name: Swfitdrive
# Connection: mongodb://127.0.0.1:27017/Swfitdrive
```

### Environment Modes

- **Development:** Detailed logging, verbose errors
- **Production:** Minimal logging, sanitized errors

---

## 📊 Monitoring & Logging

### Morgan Logging

- **Development:** Colorful, detailed request logs
- **Production:** Combined Apache-style logs

### Log Format (Development)
```
:method :url :status :response-time ms - :res[content-length]
```

### What Gets Logged
- HTTP method & URL
- Response status code
- Response time
- Content length
- User IP (in combined mode)
- Referrer & User-Agent (in combined mode)

---

## 🚀 Deployment Checklist

Before deploying to production:

- [ ] Change `JWT_SECRET` to a strong, random value
- [ ] Update `MONGO_URI` to production database
- [ ] Configure `CLOUDINARY_*` credentials
- [ ] Set `NODE_ENV=production`
- [ ] Configure `CORS_ORIGIN` to your frontend URL
- [ ] Enable HTTPS/SSL certificates
- [ ] Set up MongoDB indexes for performance
- [ ] Configure backup strategy
- [ ] Set up monitoring & alerting
- [ ] Review and adjust rate limits
- [ ] Test all API endpoints
- [ ] Set up CI/CD pipeline

---

## 📚 Additional Resources

- [Express.js Documentation](https://expressjs.com/)
- [Mongoose Documentation](https://mongoosejs.com/)
- [JWT Documentation](https://jwt.io/)
- [Cloudinary API](https://cloudinary.com/documentation)
- [MongoDB Best Practices](https://www.mongodb.com/docs/manual/)

---

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

---

## 📄 License

ISC License

---

### Real-Time Chat System

Base URL: `/api/chat`

**Technology:** Socket.IO + REST API  
**Features:** Direct messaging, typing indicators, read receipts, online status, media sharing

#### Chat Architecture:
1. **REST API** - Conversation management, message history, search
2. **WebSocket (Socket.IO)** - Real-time messaging, typing indicators, presence

---

#### REST API Endpoints

##### 1. Create or Get Conversation
```http
POST /api/chat/conversations
```
**Description:** Create new conversation or get existing one between user and service provider  
**Authentication:** Bearer token required  
**Request Body:**
```json
{
  "participantId": "service_provider_id",
  "participantModel": "ServiceProvider",
  "type": "direct",
  "relatedBooking": "booking_id",
  "relatedVehicle": "vehicle_id"
}
```
**Response:**
```json
{
  "success": true,
  "message": "Conversation created successfully",
  "data": {
    "conversation": {
      "_id": "conversation_id",
      "participants": [
        {
          "user": {
            "_id": "user_id",
            "firstName": "John",
            "lastName": "Doe",
            "profilePicture": "https://..."
          },
          "userModel": "User",
          "isActive": true
        },
        {
          "user": {
            "_id": "provider_id",
            "companyName": "Premium Rentals",
            "profilePicture": "https://..."
          },
          "userModel": "ServiceProvider",
          "isActive": true
        }
      ],
      "type": "direct",
      "status": "active",
      "lastMessage": null,
      "unreadCounts": [
        { "user": "user_id", "count": 0 },
        { "user": "provider_id", "count": 0 }
      ],
      "createdAt": "2024-12-11T10:00:00.000Z"
    }
  }
}
```

##### 2. Get All Conversations
```http
GET /api/chat/conversations?status=active&page=1&limit=20
```
**Description:** Get user's conversation list  
**Authentication:** Bearer token required  
**Query Parameters:**
- `status`: Filter by status (active, archived, closed) - default: active
- `page`: Page number - default: 1
- `limit`: Items per page - default: 20

**Response:**
```json
{
  "success": true,
  "count": 5,
  "total": 15,
  "page": 1,
  "pages": 1,
  "data": {
    "conversations": [
      {
        "_id": "conversation_id",
        "participants": [...],
        "lastMessage": {
          "content": "Hello, is the car available?",
          "timestamp": "2024-12-11T09:00:00.000Z",
          "sender": "user_id",
          "type": "text"
        },
        "unreadCount": 3,
        "type": "direct",
        "status": "active"
      }
    ]
  }
}
```

##### 3. Get Single Conversation
```http
GET /api/chat/conversations/:id
```
**Description:** Get detailed conversation information  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "data": {
    "conversation": {
      "_id": "conversation_id",
      "participants": [...],
      "relatedBooking": {
        "bookingNumber": "BK-20241211-12345",
        "status": "confirmed"
      },
      "relatedVehicle": {
        "make": "Toyota",
        "model": "Corolla",
        "images": [...]
      },
      "unreadCount": 3
    }
  }
}
```

##### 4. Get Messages
```http
GET /api/chat/conversations/:id/messages?page=1&limit=50
```
**Description:** Get message history for conversation  
**Authentication:** Bearer token required  
**Query Parameters:**
- `page`: Page number - default: 1
- `limit`: Messages per page - default: 50

**Response:**
```json
{
  "success": true,
  "count": 25,
  "total": 25,
  "page": 1,
  "pages": 1,
  "data": {
    "messages": [
      {
        "_id": "message_id",
        "conversation": "conversation_id",
        "sender": {
          "user": {
            "firstName": "John",
            "lastName": "Doe",
            "profilePicture": "https://..."
          },
          "userModel": "User"
        },
        "type": "text",
        "content": {
          "text": "Hello, is this car available for rent?"
        },
        "status": "read",
        "readBy": [
          {
            "user": "provider_id",
            "readAt": "2024-12-11T10:05:00.000Z"
          }
        ],
        "createdAt": "2024-12-11T10:00:00.000Z",
        "flags": {
          "isEdited": false,
          "isDeleted": false
        }
      }
    ]
  }
}
```

##### 5. Search Messages
```http
GET /api/chat/conversations/:id/messages/search?query=available&type=text
```
**Description:** Search messages in conversation  
**Authentication:** Bearer token required  
**Query Parameters:**
- `query`: Search text (required)
- `type`: Filter by message type (text, image, file) - optional

**Response:**
```json
{
  "success": true,
  "count": 3,
  "data": {
    "messages": [...]
  }
}
```

##### 6. Get Unread Count
```http
GET /api/chat/unread-count
```
**Description:** Get total unread messages count  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "data": {
    "totalUnread": 12,
    "unreadByConversation": [
      {
        "conversationId": "conv_id_1",
        "count": 5
      },
      {
        "conversationId": "conv_id_2",
        "count": 7
      }
    ]
  }
}
```

##### 7. Mark Conversation as Read
```http
PUT /api/chat/conversations/:id/mark-read
```
**Description:** Mark all messages in conversation as read  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "message": "Conversation marked as read"
}
```

##### 8. Archive Conversation
```http
PUT /api/chat/conversations/:id/archive
```
**Description:** Archive a conversation  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "message": "Conversation archived successfully"
}
```

##### 9. Delete Conversation
```http
DELETE /api/chat/conversations/:id
```
**Description:** Leave/delete a conversation  
**Authentication:** Bearer token required  
**Response:**
```json
{
  "success": true,
  "message": "Conversation deleted successfully"
}
```

##### 10. Upload Media
```http
POST /api/chat/upload
```
**Description:** Upload image/file for chat (before sending message)  
**Authentication:** Bearer token required  
**Content-Type:** multipart/form-data  
**Request Body:**
- `file`: Image or file (max size: depends on Cloudinary config)

**Response:**
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "url": "https://cloudinary.com/...",
    "type": "image/jpeg",
    "fileName": "photo.jpg",
    "size": 245678,
    "thumbnail": "https://cloudinary.com/..."
  }
}
```

---

#### WebSocket Events (Socket.IO)

**Connection URL:** `ws://localhost:6000` or `wss://your-domain.com`

**Authentication:** Send JWT token in connection handshake
```javascript
const socket = io('http://localhost:6000', {
  auth: {
    token: 'your_jwt_token_here'
  }
});
```

##### Client → Server Events

###### 1. Join Conversation
```javascript
socket.emit('join_conversation', conversationId);
```
**Response:**
```javascript
socket.on('joined_conversation', (data) => {
  console.log('Joined:', data.conversationId);
});
```

###### 2. Leave Conversation
```javascript
socket.emit('leave_conversation', conversationId);
```

###### 3. Send Message
```javascript
socket.emit('send_message', {
  conversationId: 'conversation_id',
  content: 'Hello!',
  type: 'text',
  tempId: 'client_temp_id', // For optimistic UI updates
  replyTo: 'message_id' // Optional: reply to message
});
```

**Confirmation:**
```javascript
socket.on('message_sent', (data) => {
  console.log('Message sent:', data.message);
  console.log('Temp ID:', data.tempId);
});
```

###### 4. Send Media Message
```javascript
// First upload media via REST API, then send message
socket.emit('send_message', {
  conversationId: 'conversation_id',
  content: {
    url: 'https://cloudinary.com/image.jpg',
    type: 'image/jpeg',
    fileName: 'photo.jpg',
    size: 245678
  },
  type: 'image',
  tempId: 'client_temp_id'
});
```

###### 5. Typing Indicator
```javascript
// User started typing
socket.emit('typing', conversationId);

// User stopped typing
socket.emit('stop_typing', conversationId);
```

###### 6. Mark as Read
```javascript
socket.emit('mark_as_read', {
  conversationId: 'conversation_id',
  messageIds: ['msg_id_1', 'msg_id_2', 'msg_id_3']
});
```

###### 7. Delete Message
```javascript
socket.emit('delete_message', {
  messageId: 'message_id',
  deleteForEveryone: true // or false for delete only for me
});
```

###### 8. Edit Message
```javascript
socket.emit('edit_message', {
  messageId: 'message_id',
  newContent: 'Updated message text'
});
```

##### Server → Client Events

###### 1. New Message
```javascript
socket.on('new_message', (data) => {
  console.log('New message:', data.message);
  console.log('In conversation:', data.conversationId);
  // Update UI with new message
});
```

###### 2. New Message Notification
```javascript
socket.on('new_message_notification', (data) => {
  console.log('New message from:', data.sender.name);
  console.log('Conversation:', data.conversationId);
  // Show notification
});
```

###### 3. User Typing
```javascript
socket.on('user_typing', (data) => {
  console.log(data.userName + ' is typing...');
  // Show typing indicator
});
```

###### 4. User Stopped Typing
```javascript
socket.on('user_stop_typing', (data) => {
  // Hide typing indicator
});
```

###### 5. Messages Read
```javascript
socket.on('messages_read', (data) => {
  console.log('Messages read:', data.messageIds);
  console.log('Read by:', data.readBy);
  // Update message status to "read"
});
```

###### 6. User Online Status
```javascript
socket.on('user_status', (data) => {
  console.log('User:', data.userId);
  console.log('Status:', data.isOnline ? 'Online' : 'Offline');
  // Update user presence indicator
});
```

###### 7. Message Deleted
```javascript
socket.on('message_deleted', (data) => {
  console.log('Message deleted:', data.messageId);
  // Remove or update message in UI
});
```

###### 8. Message Edited
```javascript
socket.on('message_edited', (data) => {
  console.log('Message edited:', data.messageId);
  console.log('New content:', data.newContent);
  // Update message in UI
});
```

###### 9. Error
```javascript
socket.on('error', (data) => {
  console.error('Socket error:', data.message);
  // Handle error
});
```

---

#### Chat Integration Example (JavaScript)

```javascript
// Initialize Socket.IO connection
const socket = io('http://localhost:6000', {
  auth: { token: userToken },
  transports: ['websocket', 'polling']
});

// Connection handlers
socket.on('connect', () => {
  console.log('✅ Connected to chat server');
  
  // Join conversation
  socket.emit('join_conversation', conversationId);
});

socket.on('disconnect', () => {
  console.log('❌ Disconnected from chat server');
});

// Listen for new messages
socket.on('new_message', (data) => {
  addMessageToUI(data.message);
  playNotificationSound();
});

// Send a message
function sendMessage(text) {
  const tempId = Date.now().toString();
  
  // Optimistic UI update
  addMessageToUI({
    _id: tempId,
    content: { text },
    status: 'sending'
  });
  
  // Send via socket
  socket.emit('send_message', {
    conversationId,
    content: text,
    type: 'text',
    tempId
  });
}

// Handle typing
let typingTimeout;
function handleTyping() {
  socket.emit('typing', conversationId);
  
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('stop_typing', conversationId);
  }, 1000);
}

// Mark messages as read
function markAsRead(messageIds) {
  socket.emit('mark_as_read', {
    conversationId,
    messageIds
  });
}
```

---

#### Chat Integration Example (Flutter)

```dart
import 'package:socket_io_client/socket_io_client.dart' as IO;

class ChatService {
  late IO.Socket socket;
  final String token;
  
  ChatService(this.token);
  
  void connect() {
    socket = IO.io('http://localhost:6000', 
      IO.OptionBuilder()
        .setTransports(['websocket'])
        .setAuth({'token': token})
        .build()
    );
    
    socket.on('connect', (_) {
      print('✅ Connected to chat');
    });
    
    socket.on('new_message', (data) {
      handleNewMessage(data);
    });
    
    socket.on('user_typing', (data) {
      showTypingIndicator(data['userName']);
    });
  }
  
  void sendMessage(String conversationId, String text) {
    socket.emit('send_message', {
      'conversationId': conversationId,
      'content': text,
      'type': 'text',
      'tempId': DateTime.now().millisecondsSinceEpoch.toString()
    });
  }
  
  void joinConversation(String conversationId) {
    socket.emit('join_conversation', conversationId);
  }
  
  void dispose() {
    socket.disconnect();
    socket.dispose();
  }
}
```

---

#### Message Types

**Supported message types:**
1. `text` - Plain text messages
2. `image` - Image files (JPEG, PNG, GIF)
3. `file` - Document files (PDF, DOC, etc.)
4. `audio` - Audio recordings
5. `video` - Video files
6. `location` - GPS coordinates
7. `system` - System-generated messages
8. `booking_update` - Booking status updates

---

#### Chat Features

✅ **Real-time Messaging** - Instant message delivery via WebSocket  
✅ **Typing Indicators** - See when other user is typing  
✅ **Read Receipts** - Double-tick when message is read  
✅ **Online Status** - See user's online/offline status  
✅ **Message History** - Paginated message retrieval  
✅ **Media Sharing** - Send images, files, documents  
✅ **Message Search** - Search within conversations  
✅ **Edit Messages** - Edit sent messages (within 1 hour)  
✅ **Delete Messages** - Delete for everyone or just yourself  
✅ **Reply to Messages** - Quote and reply to specific messages  
✅ **Unread Count** - Track unread messages per conversation  
✅ **Archive Conversations** - Archive old conversations  
✅ **Booking Context** - Link conversations to specific bookings  
✅ **Optimistic UI** - Instant message display with confirmation

---

## 👨‍💻 Author

SwiftDrive Development Team

---

## 📞 Support

For issues and questions:
- Open an issue on GitHub
- Contact: support@swiftdrive.com

---

**Last Updated:** December 11, 2025  
**API Version:** 1.0.0  
**Node Version:** 22.12.0

