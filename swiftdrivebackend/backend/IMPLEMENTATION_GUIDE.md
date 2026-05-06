# Backend Architecture - Implementation Guide

## Overview

This document outlines the complete backend refactoring with three separate user types, Redis caching, and quality best practices.

---

## Architecture

### User Types & Schemas

#### 1. **Customer User** (`User` Schema)
- **Authentication**: Firebase OAuth (mobile app)
- **What's Required**: Firebase UID
- **Profile Creation**: Via API after Firebase login
- **Features**:
  - Profile with address, phone, DOB
  - Driver license verification
  - Payment methods management
  - Booking statistics
  - Notification preferences

**Routes**: `/api/users`

```javascript
// Register/Create Profile with Firebase UID
POST /api/users/auth/register
{
  "firebaseUid": "firebase_user_id",
  "email": "customer@example.com",
  "firstName": "John",
  "lastName": "Doe",
  "phone": "1234567890",
  "dateOfBirth": "1990-01-01",
  "address": { "city": "Karachi", "country": "Pakistan" }
}

// Get Profile
GET /api/users/profile
Authorization: Bearer <JWT_TOKEN>

// Update Profile
PUT /api/users/profile
Authorization: Bearer <JWT_TOKEN>
{
  "firstName": "Jane",
  "profilePicture": "url"
}

// Add Driver License
POST /api/users/driver-license
{
  "number": "DL123456",
  "expiryDate": "2025-12-31",
  "issuingCountry": "Pakistan"
}

// Payment Methods
POST /api/users/payment-methods
GET /api/users/payment-methods
DELETE /api/users/payment-methods/:methodId

// Statistics
GET /api/users/stats
```

---

#### 2. **Service Provider** (`ServiceProvider` Schema)
- **Authentication**: Email/Password signup (no OAuth)
- **Profile**: Business details with verification flow
- **Business Types**: 
  - `rental_agency`
  - `independent_owner`
  - `fleet_operator`
  - `car_dealership`

**Verification Status Flow**:
1. `pending` → Account created, awaiting document submission
2. `under_review` → Documents submitted, awaiting admin review
3. `verified` → Admin approved, can list vehicles
4. `rejected` → Admin rejected, can resubmit
5. `suspended` → Admin suspended account

**Routes**: `/api/service-providers`

```javascript
// Register Service Provider
POST /api/service-providers/auth/register
{
  "companyName": "ABC Rentals",
  "businessType": "rental_agency",
  "ownerName": { "firstName": "Ahmed", "lastName": "Ali" },
  "email": "owner@abc.com",
  "password": "SecurePassword123",
  "phone": { "primary": "03001234567" },
  "businessAddress": { /* details */ },
  "registration": { "businessLicenseNumber": "BL123", "taxId": "TAX123" }
}

// Login
POST /api/service-providers/auth/login
{
  "email": "owner@abc.com",
  "password": "SecurePassword123"
}

// Get Profile
GET /api/service-providers/profile
Authorization: Bearer <JWT_TOKEN>

// Update Profile
PUT /api/service-providers/profile

// Change Password
PUT /api/service-providers/auth/change-password

// Get Statistics
GET /api/service-providers/stats

// Terms & Agreements
POST /api/service-providers/agree-terms
GET /api/service-providers/agreement-status
```

---

#### 3. **Admin** (`Admin` Schema)
- **Authentication**: Email/Password
- **Roles**:
  - `super_admin`: Full system access, manage admins
  - `admin`: Verify providers, manage users, handle disputes
  - `moderator`: Moderate content, handle customer issues
- **Permissions**: Granular permission system

**Routes**: `/api/admin/auth`

```javascript
// Login Admin
POST /api/admin/auth/login
{
  "email": "admin@swiftdrive.com",
  "password": "SecurePassword123"
}

// Get Profile
GET /api/admin/auth/profile
Authorization: Bearer <JWT_TOKEN>

// Update Profile
PUT /api/admin/auth/profile

// Change Password
PUT /api/admin/auth/change-password

// View Activities
GET /api/admin/auth/activities

// View Login History
GET /api/admin/auth/login-history

// Get Permissions
GET /api/admin/auth/permissions
```

---

## Authentication & Authorization

### Middleware: `auth.js`

```javascript
// Protect Route - Verify JWT Token
router.use(protect);

// Verify Specific Role
router.use(verifyCustomer);    // Only customers
router.use(verifyServiceProvider); // Only verified service providers
router.use(verifyAdmin);       // Only admins
router.use(verifySuperAdmin);  // Only super admins

// Authorize Multiple Roles
router.use(authorize('customer', 'service_provider'));

// Check Ownership (Custom Logic)
router.use(checkOwnership((req) => req.user._id === req.params.userId));
```

### Token Structure

**Customer Token Payload**:
```javascript
{
  id: userId,
  role: 'customer',
  type: 'access',
  firebaseUid: 'firebase_uid'
}
```

**Service Provider Token Payload**:
```javascript
{
  id: providerId,
  role: 'service_provider',
  type: 'access'
}
```

**Admin Token Payload**:
```javascript
{
  id: adminId,
  role: 'admin',
  adminLevel: 'super_admin|admin|moderator',
  type: 'access'
}
```

---

## Services & Utilities

### 1. Auth Service (`authService.js`)

**Token Management**:
```javascript
generateToken(payload, expiresIn)           // Generate JWT
verifyToken(token)                          // Verify & decode JWT
generateTokensByRole.customer(id, firebaseUid)
generateTokensByRole.service_provider(id)
generateTokensByRole.admin(id, adminLevel)
generateRefreshToken(userId, role)
blacklistToken(token)                       // Add to blacklist
isTokenBlacklisted(token)                   // Check if blacklisted
```

**Password Management**:
```javascript
hashPassword(plainPassword)                 // Hash with bcrypt
comparePassword(plainPassword, hash)        // Compare passwords
```

**Session Management**:
```javascript
cacheUserSession(userId, role, data, ttl)
getCachedUserSession(userId, role)
invalidateUserSession(userId, role)
```

### 2. Response Service (`responseService.js`)

**Standard Responses**:
```javascript
sendSuccess(res, statusCode, message, data)
sendError(res, statusCode, message, error)
sendAuthResponse(res, statusCode, message, user, token, refreshToken)
sanitizeUser(user, role)                    // Remove sensitive data
formatValidationErrors(errors)
asyncHandler(asyncFn)                       // Wrap async controllers
getPaginationMeta(total, page, limit)
sendPaginatedResponse(res, data, pagination, message, statusCode)
```

### 3. Redis Configuration (`redis.js`)

**Features**:
- Session caching
- Token blacklisting
- User profile caching
- Service provider listing cache
- Rate limiting support
- Real-time notifications queue

**Usage**:
```javascript
const { connectRedis, getRedisClient, getOrSetCache, invalidateCache } = require('./config/redis');

// Connect at startup
await connectRedis();

// Cache helper
const data = await getOrSetCache('key', async () => {
  return await expensiveOperation();
}, 3600); // 1 hour TTL

// Invalidate cache
invalidateCache('user:*'); // Pattern-based
invalidateCache('user:123'); // Specific key
```

---

## Response Format

All API responses follow this standard format:

```javascript
// Success Response
{
  success: true,
  statusCode: 200,
  message: "Operation successful",
  data: { /* response data */ },
  timestamp: "2024-01-01T00:00:00Z"
}

// Error Response
{
  success: false,
  statusCode: 400,
  message: "Error message",
  error: { /* error details - only in development */ },
  timestamp: "2024-01-01T00:00:00Z"
}

// Auth Response
{
  success: true,
  statusCode: 200,
  message: "Login successful",
  data: {
    user: { /* sanitized user data */ },
    accessToken: "jwt_token",
    refreshToken: "refresh_token" // optional
  },
  timestamp: "2024-01-01T00:00:00Z"
}

// Paginated Response
{
  success: true,
  statusCode: 200,
  message: "Data retrieved",
  data: [ /* array of items */ ],
  pagination: {
    total: 100,
    page: 1,
    limit: 20,
    totalPages: 5,
    hasNextPage: true,
    hasPrevPage: false
  },
  timestamp: "2024-01-01T00:00:00Z"
}
```

---

## Best Practices Implemented

### 1. **Code Quality**
- ✅ Centralized error handling via `asyncHandler`
- ✅ Consistent response format across all endpoints
- ✅ Input validation before processing
- ✅ Proper HTTP status codes
- ✅ Comprehensive error messages

### 2. **Security**
- ✅ Role-based access control (RBAC)
- ✅ Password hashing with bcrypt (10 rounds)
- ✅ JWT token expiration
- ✅ Token blacklisting support
- ✅ Rate limiting on auth endpoints
- ✅ Sensitive data removal in responses
- ✅ Account suspension checks
- ✅ IP tracking for login history

### 3. **Performance**
- ✅ Redis caching for frequently accessed data
- ✅ Session caching (1-2 hours TTL)
- ✅ Optimized database indexes
- ✅ Compound indexes for common queries
- ✅ Pagination support
- ✅ Async/await error handling
- ✅ Login history limitation (last 50 entries)

### 4. **Maintainability**
- ✅ Single responsibility principle (services)
- ✅ Reusable utility functions
- ✅ Clear separation of concerns
- ✅ Well-documented code
- ✅ Consistent naming conventions
- ✅ Centralized authentication logic

### 5. **Scalability**
- ✅ Database indexing for quick queries
- ✅ Redis for horizontal scaling
- ✅ Stateless JWT authentication
- ✅ Separated service provider endpoints
- ✅ Separate admin routes

---

## Environment Variables

Add to `.env`:

```env
# Database
MONGO_URI=mongodb://...

# JWT
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRE=7d

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=optional_password

# Email/Communications
EMAIL_SERVICE=gmail
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_app_password

# Cloudinary (for image uploads)
CLOUDINARY_NAME=your_name
CLOUDINARY_API_KEY=your_key
CLOUDINARY_API_SECRET=your_secret

# Environment
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000

# Terms Version
TERMS_VERSION=1.0
```

---

## Database Indexes

All models have proper indexes for optimization:

**User Indexes**:
```javascript
firebaseUid, email, phone, isActive, city
Compound: (isActive, isProfileComplete), (firebaseUid, isActive)
```

**ServiceProvider Indexes**:
```javascript
email, verification_status, rating, featured status, businessType, city
Text: companyName, description, city
Compound: (verification_status, isActive), (rating, isActive)
```

**Admin Indexes**:
```javascript
email (unique), isActive, adminLevel
```

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Install Redis (if not using cloud)
```bash
# Windows: Download from https://github.com/microsoftarchive/redis/releases
# Mac: brew install redis
# Linux: sudo apt-get install redis-server
```

### 3. Start Redis
```bash
# Windows: redis-server
# Mac/Linux: redis-server
```

### 4. Update Server Configuration
Update `server.js` to initialize Redis:

```javascript
const { connectRedis } = require('./src/config/redis');

const startServer = async () => {
    // Connect to database
    await connectDB();
    
    // Connect to Redis
    await connectRedis();
    
    // ... rest of server setup
    server.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};
```

### 5. Start Server
```bash
npm run dev
```

---

## Migration Guide

If migrating from old system:

1. **User Schema Migration**:
   - Remove `role` field from customers
   - Move existing `ServiceProvider` data to new schema
   - Create Admin accounts manually

2. **Token Migration**:
   - Invalidate all existing tokens (they won't verify with new system)
   - Users need to re-authenticate

3. **Data Validation**:
   - Ensure all emails are lowercase
   - Verify phone numbers format
   - Validate Firebase UIDs

---

## API Testing

### 1. Test Customer Flow
```bash
# 1. Register with Firebase UID
POST /api/users/auth/register

# 2. Get Profile
GET /api/users/profile

# 3. Update Profile
PUT /api/users/profile

# 4. Add Payment Method
POST /api/users/payment-methods
```

### 2. Test Service Provider Flow
```bash
# 1. Register
POST /api/service-providers/auth/register

# 2. Login
POST /api/service-providers/auth/login

# 3. Get Profile
GET /api/service-providers/profile

# 4. Update Profile
PUT /api/service-providers/profile
```

### 3. Test Admin Flow
```bash
# 1. Login (admin must exist in DB)
POST /api/admin/auth/login

# 2. Get Profile
GET /api/admin/auth/profile

# 3. View Activities
GET /api/admin/auth/activities
```

---

## Troubleshooting

### Redis Connection Issues
```javascript
// Redis connection is optional and graceful
// System works without Redis but without caching benefits
```

### JWT Token Errors
```javascript
// TokenExpiredError: Token has expired
// JsonWebTokenError: Invalid token
// Verify JWT_SECRET matches
```

### Role Authorization Failed
```javascript
// Check token payload has correct role
// Verify middleware ordering in routes
// Ensure user exists in database
```

---

## Future Enhancements

- [ ] Implement refresh token rotation
- [ ] Add OAuth for service providers
- [ ] Email verification for accounts
- [ ] Two-factor authentication
- [ ] Audit logging for all admin actions
- [ ] API key authentication for service providers
- [ ] WebSocket for real-time notifications
- [ ] GraphQL API alternative

---

## Support

For questions or issues:
1. Check this documentation
2. Review error messages in logs
3. Verify database connection
4. Ensure Redis is running
5. Check environment variables

