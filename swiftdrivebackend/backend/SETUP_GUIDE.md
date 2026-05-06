# Server Initialization - Quick Setup

## Required Update for `server.js`

The server needs to initialize Redis when it starts. Here's the update needed:

### Current Code Pattern (Example from your server.js):

```javascript
// server.js
const app = require('./app');
const connectDB = require('./src/config/database');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();
        
        const server = app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

startServer();
```

### Updated Code (ADD Redis Initialization):

```javascript
// server.js
const app = require('./app');
const connectDB = require('./src/config/database');
const { connectRedis } = require('./src/config/redis');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        // Connect to MongoDB
        await connectDB();
        console.log('✓ Database connected');
        
        // Connect to Redis
        await connectRedis();
        console.log('✓ Redis connected');
        
        const server = app.listen(PORT, () => {
            console.log(`✓ Server running on port ${PORT}`);
            console.log(`✓ All services initialized successfully`);
        });

        // Graceful shutdown
        process.on('SIGTERM', async () => {
            console.log('SIGTERM received, shutting down gracefully');
            server.close(() => {
                console.log('Server closed');
                process.exit(0);
            });
        });

    } catch (error) {
        console.error('✗ Failed to start server:', error);
        process.exit(1);
    }
};

startServer();
```

---

## Environment Variables (.env)

Create or update `.env` file with:

```env
# ==================== DATABASE ====================
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/database
MONGO_DB_NAME=swiftdrive

# ==================== JWT ====================
JWT_SECRET=your-super-secret-key-min-32-characters-long!!!
JWT_EXPIRE=7d

# ==================== REDIS ====================
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# ==================== EMAIL ====================
EMAIL_SERVICE=gmail
EMAIL_USER=your-email@gmail.com
EMAIL_PASSWORD=your-app-specific-password
EMAIL_FROM=noreply@swiftdrive.com

# ==================== CLOUDINARY ====================
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret

# ==================== SERVER ====================
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000

# ==================== FIREBASE ====================
FIREBASE_API_KEY=your-firebase-api-key
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id

# ==================== RATE LIMITING ====================
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

---

## Installation & Startup Checklist

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Install Redis

**Windows**:
- Download from: https://github.com/microsoftarchive/redis/releases
- Or use Windows Subsystem for Linux (WSL)
- Or use Redis Cloud: https://redis.com/try-free/

**macOS**:
```bash
brew install redis
redis-server
```

**Linux**:
```bash
sudo apt-get update
sudo apt-get install redis-server
redis-server
```

### 3. Create `.env` File
Copy the environment variables above and update with your credentials

### 4. Verify Setup
```bash
# Test MongoDB connection
mongo <MONGO_URI>

# Test Redis connection
redis-cli ping
# Should return: PONG
```

### 5. Start Server
```bash
npm run dev
```

Expected output:
```
✓ Database connected
✓ Redis connected
✓ Server running on port 5000
✓ All services initialized successfully
```

---

## Testing the Implementation

### 1. Test Customer Registration

**Using cURL**:
```bash
curl -X POST http://localhost:5000/api/users/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firebaseUid": "firebase_user_123",
    "email": "customer@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "phone": "03001234567",
    "address": {
      "street": "123 Main St",
      "city": "Karachi",
      "country": "Pakistan"
    }
  }'
```

**Expected Response** (200 OK):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "...",
      "firstName": "John",
      "lastName": "Doe",
      "email": "customer@example.com"
    },
    "accessToken": "jwt_token_here"
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

### 2. Test Service Provider Registration

```bash
curl -X POST http://localhost:5000/api/service-providers/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "ABC Rentals",
    "businessType": "rental_agency",
    "ownerName": {
      "firstName": "Ahmed",
      "lastName": "Ali"
    },
    "email": "owner@abc.com",
    "password": "SecurePassword123",
    "phone": {
      "primary": "03005555555"
    },
    "businessAddress": {
      "city": "Karachi",
      "country": "Pakistan"
    }
  }'
```

### 3. Test Admin Login

First, create an admin in MongoDB:
```javascript
db.admins.insertOne({
  firstName: "Admin",
  lastName: "User",
  email: "admin@swiftdrive.com",
  password: "hashed_password", // bcrypt hash
  adminLevel: "super_admin",
  isActive: true,
  permissions: { /* all permissions */ },
  recentActivities: [],
  loginHistory: []
})
```

Then login:
```bash
curl -X POST http://localhost:5000/api/admin/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@swiftdrive.com",
    "password": "SecurePassword123"
  }'
```

### 4. Test Protected Endpoint

```bash
curl -X GET http://localhost:5000/api/users/profile \
  -H "Authorization: Bearer jwt_token_here"
```

---

## Debugging Tips

### 1. Enable Detailed Logging
Add to `server.js`:
```javascript
const morgan = require('morgan');
app.use(morgan('dev')); // Logs all HTTP requests
```

### 2. Check Redis Connection
```bash
redis-cli ping
redis-cli INFO server
redis-cli KEYS "*"
```

### 3. Check JWT Token
Use https://jwt.io to decode and inspect tokens

### 4. MongoDB Errors
- Check connection string in `.env`
- Verify credentials
- Check firewall rules for Atlas

### 5. Common Issues

| Issue | Solution |
|-------|----------|
| "Cannot connect to Redis" | Start Redis: `redis-server` |
| "JWT_SECRET not found" | Add `JWT_SECRET` to `.env` |
| "ENOENT: no such file" | Run `npm install` |
| "Validation failed" | Check request body fields match schema |
| "Unauthorized" | Check JWT token is valid and not expired |
| "Forbidden" | Check user role matches endpoint requirements |

---

## API Endpoint Summary

### Customer Endpoints (`/api/users`)
```
POST   /auth/register          - Register with Firebase UID
GET    /profile                - Get profile
PUT    /profile                - Update profile
PUT    /notifications          - Update notification settings
POST   /driver-license         - Add driver license
GET    /driver-license         - Get driver license
POST   /payment-methods        - Add payment method
GET    /payment-methods        - Get all payment methods
DELETE /payment-methods/:id    - Delete payment method
GET    /stats                  - Get statistics
```

### Service Provider Endpoints (`/api/service-providers`)
```
POST   /auth/register          - Register provider
POST   /auth/login             - Login
GET    /profile                - Get profile
PUT    /profile                - Update profile
PUT    /auth/change-password   - Change password
GET    /stats                  - Get statistics
POST   /agree-terms            - Accept terms
GET    /agreement-status       - Get agreement status
```

### Admin Endpoints (`/api/admin/auth`)
```
POST   /login                  - Login admin
GET    /profile                - Get profile
PUT    /profile                - Update profile
PUT    /change-password        - Change password
GET    /activities             - Get activities
GET    /login-history          - Get login history
GET    /permissions            - Get permissions
```

---

## Production Considerations

1. **Redis Cloud**: Use https://redis.com/try-free/ for cloud hosting
2. **Environment Variables**: Never commit `.env` to git
3. **SSL/HTTPS**: Enable in production
4. **CORS**: Update `CLIENT_URL` for your frontend domain
5. **Rate Limiting**: Adjust based on your needs
6. **Logging**: Use structured logging with Winston/Morgan
7. **Monitoring**: Set up APM (Application Performance Monitoring)
8. **Backup**: Configure MongoDB backups
9. **Security Headers**: Use Helmet.js middleware
10. **Input Validation**: Use Joi or Yup for schema validation

---

## Next Steps (What to Implement Next)

1. **✅ User Authentication** - DONE
2. **✅ Service Provider Auth** - DONE
3. **✅ Admin Auth** - DONE
4. **⏳ Booking Controller** - Apply same patterns
5. **⏳ Vehicle Controller** - Apply same patterns
6. **⏳ Chat Controller** - Apply same patterns
7. **⏳ Admin Management** - Provider verification, user management
8. **⏳ Payment Integration** - Stripe/card processing
9. **⏳ Notification System** - Email, SMS, push
10. **⏳ API Documentation** - Swagger/OpenAPI

---

## Support Resources

- Mongoose Docs: https://mongoosejs.com/
- Redis Docs: https://redis.io/docs/
- JWT Docs: https://jwt.io/
- Express Docs: https://expressjs.com/
- Firebase Docs: https://firebase.google.com/docs

---

**Everything is ready! Start with the checklist above and test each endpoint.**

