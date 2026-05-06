# SwiftDrive API Testing Guide

## 🚀 Quick Start Options

### Option 1: Thunder Client (Already Installed) ⚡ **FASTEST**

1. **Open Thunder Client**
   - Click Thunder Client icon in VS Code sidebar
   - Or press `Ctrl+Shift+P` → "Thunder Client: New Request"

2. **Import Collection**
   - Click "Collections" → "Menu" → "Import"
   - Select `tests/thunder-collection.json`

3. **Set Environment Variables**
   - Click "Env" → "Create Environment"
   - Name: "Local"
   - Add variables:
     ```
     baseUrl: http://localhost:6000
     token: (will be auto-filled after login)
     vehicleId: (will be auto-filled after adding vehicle)
     ```

4. **Run Tests in Order**
   - Start server: `npm run dev`
   - Run: Provider Signup → Login → Add Vehicle → Test other endpoints

### Option 2: REST Client Extension (Recommended for Complex Testing)

1. **Install Extension**
   ```
   humao.rest-client
   ```

2. **Use the Test File**
   - Open `tests/api-tests.http`
   - Click "Send Request" above any request
   - Or press `Ctrl+Alt+R` (Windows/Linux) or `Cmd+Alt+R` (Mac)

3. **Auto Token Management**
   - Login request auto-saves token
   - All subsequent requests use it automatically

### Option 3: Postman

1. **Import Collection**
   - Open Postman
   - Click "Import" → Select `tests/postman-collection.json`

2. **Set Environment**
   - Click "Environments" → "Create Environment"
   - Name: "Local"
   - Variables:
     ```
     baseUrl: http://localhost:6000
     token: (leave empty, will auto-fill)
     vehicleId: (leave empty, will auto-fill)
     ```

---

## 📋 Testing Flow for Frontend Integration

### Complete Testing Flow

```
1. Health Check
   ↓
2. Provider Signup
   ↓
3. Provider Login (Save Token)
   ↓
4. Get Profile
   ↓
5. Add Vehicle (Save Vehicle ID)
   ↓
6. Get All Vehicles
   ↓
7. Update Vehicle
   ↓
8. Check Availability (No Auth Required)
   ↓
9. Get Provider Bookings
   ↓
10. Get Dashboard Stats
```

### For Customer Flow (When Customer Auth is Ready)

```
1. Customer Signup
   ↓
2. Customer Login (Save Customer Token)
   ↓
3. Check Vehicle Availability
   ↓
4. Create Booking
   ↓
5. Get Customer Bookings
   ↓
6. Cancel Booking (if needed)
```

### For Provider Booking Management

```
1. Get Provider Bookings
   ↓
2. Confirm/Reject Booking
   ↓
3. Start Booking (Mark Active)
   ↓
4. Complete Booking
   ↓
5. Get Booking Statistics
```

---

## 🎯 Critical Endpoints for Frontend

### Authentication & Profile
- `POST /api/service-providers/signup` - Register provider
- `POST /api/service-providers/login` - Get auth token
- `GET /api/service-providers/profile` - User profile
- `POST /api/service-providers/logout` - Logout

### Vehicle Management (Provider Side)
- `POST /api/service-providers/vehicles` - Add vehicle
- `GET /api/service-providers/vehicles` - List vehicles (with filters)
- `GET /api/service-providers/vehicles/:id` - Vehicle details
- `PUT /api/service-providers/vehicles/:id` - Update vehicle
- `PATCH /api/service-providers/vehicles/:id/availability` - Update status
- `POST /api/service-providers/vehicles/:id/images` - Upload images
- `DELETE /api/service-providers/vehicles/:id/images/:imageId` - Delete image

### Customer Booking Flow
- `POST /api/bookings/check-availability` - Check availability (public)
- `POST /api/bookings` - Create booking (customer auth)
- `GET /api/bookings` - List customer bookings
- `GET /api/bookings/:id` - Booking details
- `PATCH /api/bookings/:id/cancel` - Cancel booking

### Provider Booking Management
- `GET /api/service-providers/bookings` - List provider bookings
- `PATCH /api/service-providers/bookings/:id/confirm` - Confirm booking
- `PATCH /api/service-providers/bookings/:id/reject` - Reject booking
- `PATCH /api/service-providers/bookings/:id/start` - Start rental
- `PATCH /api/service-providers/bookings/:id/complete` - Complete rental

---

## 🔐 Token Management for Frontend

### Save Token After Login

```javascript
// Frontend Example
const response = await fetch('http://localhost:6000/api/service-providers/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'provider@test.com',
    password: 'Test123!@#'
  })
});

const data = await response.json();
if (data.success) {
  // Save token to localStorage or state management
  localStorage.setItem('token', data.data.token);
}
```

### Use Token in Requests

```javascript
// Frontend Example
const token = localStorage.getItem('token');

const response = await fetch('http://localhost:6000/api/service-providers/profile', {
  method: 'GET',
  headers: {
    'Authorization': `Bearer ${token}`
  }
});
```

---

## 📊 Testing Scenarios

### Scenario 1: Provider Registration & Setup
1. Sign up as provider
2. Login and get token
3. Update profile with business hours
4. Add bank details
5. Add first vehicle

### Scenario 2: Vehicle Management
1. Add multiple vehicles
2. Test pagination: `?page=1&limit=5`
3. Test filters: `?status=available&category=sedan`
4. Test search: `?search=Toyota`
5. Update vehicle pricing
6. Upload vehicle images

### Scenario 3: Booking Flow (Requires Customer Auth)
1. Check vehicle availability
2. Create booking
3. Provider confirms booking
4. Provider starts booking (pickup)
5. Provider completes booking (return)

### Scenario 4: Error Handling
1. Test invalid credentials
2. Test expired token
3. Test invalid vehicle ID
4. Test missing required fields
5. Test rate limiting (6+ login attempts)

---

## 🐛 Common Issues & Solutions

### Issue: "401 Unauthorized"
**Solution:** 
- Check if token is included in Authorization header
- Format: `Bearer YOUR_TOKEN_HERE`
- Token might be expired (30 days validity)

### Issue: "Rate limit exceeded"
**Solution:**
- Wait 15 minutes
- Or restart server to reset rate limits
- Increase limits in `src/routes/serviceProviderAuth.routes.js`

### Issue: "Vehicle not found"
**Solution:**
- Make sure vehicle ID is correct
- Check if vehicle belongs to logged-in provider
- Use ID from vehicle creation response

### Issue: "CORS error"
**Solution:**
- Check `.env` file has `CORS_ORIGIN=*`
- Or set specific frontend URL: `CORS_ORIGIN=http://localhost:3000`

---

## 🔄 Frontend Integration Checklist

### API Client Setup
- [ ] Create axios instance with base URL
- [ ] Add token interceptor for authenticated requests
- [ ] Handle 401 errors (redirect to login)
- [ ] Handle 429 rate limit errors
- [ ] Add loading states
- [ ] Add error handling

### Authentication Flow
- [ ] Signup form with validation
- [ ] Login form with "remember me"
- [ ] Token storage (localStorage/cookies)
- [ ] Auto-login on page load
- [ ] Logout functionality
- [ ] Protected routes

### Vehicle Management
- [ ] Vehicle list with pagination
- [ ] Search & filter UI
- [ ] Add vehicle form
- [ ] Edit vehicle form
- [ ] Image upload with preview
- [ ] Delete confirmation
- [ ] Status toggle

### Booking Management
- [ ] Availability calendar
- [ ] Booking form
- [ ] Booking list with filters
- [ ] Booking details view
- [ ] Confirm/reject actions
- [ ] Status updates

---

## 📱 Sample Frontend API Service

```javascript
// api.service.js
import axios from 'axios';

const API = axios.create({
  baseURL: 'http://localhost:6000',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add token to all requests
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle errors globally
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  signup: (data) => API.post('/api/service-providers/signup', data),
  login: (data) => API.post('/api/service-providers/login', data),
  logout: () => API.post('/api/service-providers/logout'),
  getProfile: () => API.get('/api/service-providers/profile'),
  updateProfile: (data) => API.put('/api/service-providers/profile', data),
};

// Vehicle APIs
export const vehicleAPI = {
  getAll: (params) => API.get('/api/service-providers/vehicles', { params }),
  getById: (id) => API.get(`/api/service-providers/vehicles/${id}`),
  create: (data) => API.post('/api/service-providers/vehicles', data),
  update: (id, data) => API.put(`/api/service-providers/vehicles/${id}`, data),
  delete: (id) => API.delete(`/api/service-providers/vehicles/${id}`),
  uploadImages: (id, formData) => 
    API.post(`/api/service-providers/vehicles/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
};

// Booking APIs
export const bookingAPI = {
  checkAvailability: (data) => API.post('/api/bookings/check-availability', data),
  getProviderBookings: (params) => 
    API.get('/api/service-providers/bookings', { params }),
  confirm: (id) => 
    API.patch(`/api/service-providers/bookings/${id}/confirm`),
  reject: (id, data) => 
    API.patch(`/api/service-providers/bookings/${id}/reject`, data),
  start: (id, data) => 
    API.patch(`/api/service-providers/bookings/${id}/start`, data),
  complete: (id, data) => 
    API.patch(`/api/service-providers/bookings/${id}/complete`, data),
};

export default API;
```

---

## 🎬 Quick Test Script

Run all basic tests in sequence:

```bash
# 1. Start server
npm run dev

# 2. In Thunder Client:
# - Import collection
# - Set baseUrl environment variable
# - Run requests in order:
#   a) Health Check
#   b) Provider Signup
#   c) Provider Login (auto-saves token)
#   d) Get Profile
#   e) Add Vehicle (auto-saves vehicleId)
#   f) Get All Vehicles
```

---

## 📚 Next Steps

1. **Test All Endpoints** - Use Thunder Client to test each endpoint
2. **Document Issues** - Note any bugs or unexpected behavior
3. **Create Customer Auth** - Implement customer signup/login for full booking flow
4. **Integrate Frontend** - Use the API service code above
5. **Add Image Upload** - Test vehicle image upload functionality
6. **Test Error Handling** - Verify error responses work correctly

---

**Pro Tips:**
- ✅ Use Thunder Client for quick testing during development
- ✅ Use REST Client for documentation and sharing with team
- ✅ Use Postman for complex workflows and automation
- ✅ Always test error cases, not just happy paths
- ✅ Keep test credentials separate from production
