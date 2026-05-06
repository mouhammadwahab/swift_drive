# SwiftDrive Client Portal - Setup & Usage Guide

## Overview
A complete Next.js client portal for the SwiftDrive car rental platform with:
- **Authentication**: Email/Password login and signup
- **Dashboard**: View and manage bookings
- **Inspections**: Upload images for pre-rental and post-rental vehicle inspections
- **Image Management**: View and manage inspection photos with real-time upload

## Installation

### Prerequisites
- Node.js 16+ and npm
- Backend API running at `http://localhost:6000`

### Setup Steps

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment Variables**
   
   Create `.env.local` file:
   ```
   NEXT_PUBLIC_API_URL=http://localhost:6000/api
   NEXT_PUBLIC_APP_NAME=SwiftDrive Client Portal
   ```

3. **Start Development Server**
   ```bash
   npm run dev
   ```

4. **Open in Browser**
   ```
   http://localhost:3000
   ```

## Features

### 1. Authentication System

#### Login/Signup Page (`/login`)
- Email-based authentication
- Create new account with personal details
- Form validation and error handling
- Auto-redirect to dashboard after successful login
- Password validation (minimum 8 characters)

**Required Fields for Signup:**
- First Name
- Last Name
- Email
- Password (8+ characters)
- Phone Number
- Date of Birth
- City
- Country

#### Session Management
- JWT tokens stored in httpOnly cookies
- Automatic token refresh handling
- Logout functionality
- Protected routes with auto-redirect

### 2. Dashboard (`/dashboard`)

**Main Features:**
- View all personal bookings in sidebar
- Select booking to view details
- Real-time booking status display
- View inspection images (pre-rental & post-rental)

**Booking Information Displayed:**
- Vehicle details (make, model, year)
- Rental dates and duration
- Current status (pending, confirmed, active, completed)
- Total price
- Location information

### 3. Vehicle Inspection System

#### Pre-Rental Inspection
- Submit before vehicle pickup
- Upload vehicle photos (up to 10 images)
- Enter current mileage
- Record fuel level
- Add additional notes

#### Post-Rental Inspection
- Submit after vehicle return
- Upload return vehicle photos
- Compare with pre-rental inspection
- Automatic damage detection via AI
- Generate comparison report

**Image Upload Features:**
- Support for JPEG, PNG, GIF, WebP
- Maximum 5MB per image
- Preview before upload
- Easy add/remove functionality
- Progress tracking

### 4. Protected Routes

All authenticated routes use the `ProtectedRoute` component:
- Automatic redirect to login if not authenticated
- Session restoration on app reload
- Real-time authentication state management

## Architecture

### Directory Structure

```
src/
├── app/
│   ├── layout.js           # Root layout with Toaster
│   ├── page.js             # Home redirect page
│   ├── globals.css         # Global styles
│   ├── login/
│   │   └── page.js         # Login/Signup page
│   └── dashboard/
│       └── page.js         # Dashboard page
├── components/
│   ├── Navbar.js           # Navigation bar
│   ├── ProtectedRoute.js   # Route protection wrapper
│   ├── ImageUploader.js    # Image upload component
│   └── InspectionForm.js   # Inspection form component
├── lib/
│   ├── api.js              # API client with interceptors
│   └── auth.js             # Authentication utilities
└── store/
    ├── authStore.js        # Zustand auth store
    └── bookingStore.js     # Zustand booking store
```

### State Management

**Zustand Stores:**

1. **authStore** - User authentication state
   ```javascript
   - user: Current user object
   - token: JWT token
   - isAuthenticated: Boolean flag
   - loginUser(): Authenticate user
   - fetchUserProfile(): Get current user
   - updateProfile(): Update user info
   - logoutUser(): Clear auth state
   ```

2. **bookingStore** - Booking and inspection state
   ```javascript
   - bookings: Array of user bookings
   - currentBooking: Selected booking
   - submitPreRentalInspection()
   - submitPostRentalInspection()
   - cancelBooking()
   ```

### API Integration

**Base URL:** `http://localhost:6000/api`

**Endpoints Used:**

```
Authentication:
POST   /users/profile                    - Create/update profile
GET    /users/profile/firebase/:uid      - Get profile by Firebase UID
GET    /users/me                         - Get current user (protected)
PUT    /users/profile                    - Update profile (protected)
PUT    /users/driver-license             - Update license (protected)

Bookings:
GET    /bookings                         - Get user bookings (protected)
GET    /bookings/:id                     - Get booking details (protected)
POST   /bookings                         - Create booking (protected)
PATCH  /bookings/:id/cancel              - Cancel booking (protected)

Inspections:
POST   /damage-detection/inspections/:id/pre-rental   - Submit pre-rental
POST   /damage-detection/inspections/:id/post-rental  - Submit post-rental
GET    /damage-detection/inspections/:id              - Get inspection
```

## Key Technologies

- **Next.js 16** - React framework
- **React 19** - UI library
- **Zustand** - State management
- **Axios** - HTTP client
- **React Hot Toast** - Notifications
- **React Icons** - Icon library
- **Tailwind CSS** - Styling
- **js-cookie** - Cookie management

## Authentication Flow

### Login Flow:
```
1. User enters credentials
2. Frontend generates mock Firebase UID
3. Send credentials + UID to /users/profile
4. Backend creates/updates user profile
5. Backend returns JWT token
6. Store token in httpOnly cookie
7. Redirect to dashboard
```

### Protected Route Flow:
```
1. User visits /dashboard
2. ProtectedRoute checks localStorage for token
3. If token exists, render component
4. If token missing, redirect to /login
5. On route change, re-validate token
```

## Usage Examples

### Login
1. Navigate to `http://localhost:3000/login`
2. Enter email and password
3. Click "Login" button
4. Automatically redirected to dashboard

### Create Account
1. Navigate to `http://localhost:3000/login`
2. Click "Don't have an account? Sign Up"
3. Fill all required fields
4. Click "Create Account"
5. New profile created and logged in

### View Bookings
1. On dashboard, bookings list in sidebar
2. Click any booking to view details
3. Booking information displayed in main area
4. View inspection images if available

### Submit Inspection
1. Select booking from sidebar
2. Scroll to inspection form
3. Enter mileage and fuel level
4. Click "Add Images" to upload photos
5. Add optional notes
6. Click "Submit Inspection"
7. Images uploaded and processed

## Error Handling

- **401 Unauthorized**: Token expired → redirect to login
- **400 Bad Request**: Missing/invalid data → show error toast
- **500 Server Error**: Server error → show error notification
- **Network Error**: Connection issue → show retry option

All errors display as toast notifications at top-right corner.

## Security Features

- **JWT Authentication**: Secure token-based auth
- **HTTP Only Cookies**: Prevent XSS attacks
- **CORS Headers**: Cross-origin request handling
- **Route Protection**: Unauthorized access prevention
- **Auto Logout**: Invalid token handling
- **Password Validation**: Minimum length enforcement

## Customization

### Update API URL
Edit `.env.local`:
```
NEXT_PUBLIC_API_URL=https://your-api.com/api
```

### Modify Theme Colors
Edit `src/app/globals.css` or components:
```javascript
// Change primary color from blue to other color
className="bg-blue-600" // Change blue to your color
```

### Add New Pages
Create new folder in `src/app/`:
```
src/app/new-page/
├── page.js
└── layout.js
```

## Troubleshooting

### Login not working
- Check API URL in `.env.local`
- Verify backend is running on port 6000
- Check browser console for errors
- Check Network tab in DevTools

### Images not uploading
- Verify file size < 5MB
- Check supported formats (JPEG, PNG, GIF, WebP)
- Verify Cloudinary credentials on backend
- Check CloudinaryAPI status

### Dashboard not loading
- Verify JWT token in cookies
- Check if user profile exists in database
- Verify token hasn't expired
- Check backend /users/me endpoint

### Session lost after refresh
- Check if cookies are enabled
- Verify `authStore.js` initialization in `layout.js`
- Clear browser cache and retry
- Check if token is stored correctly

## Development Tips

### Enable Debug Mode
Add to components:
```javascript
console.log('Auth State:', useAuthStore());
console.log('Booking State:', useBookingStore());
```

### Test Image Upload
Use small PNG images (< 1MB) for faster testing.

### Mock Backend Testing
If backend is unavailable, modify `src/lib/api.js` to return mock data.

## Production Deployment

### Build for Production
```bash
npm run build
npm start
```

### Environment Variables for Production
```
NEXT_PUBLIC_API_URL=https://your-production-api.com/api
NODE_ENV=production
```

### Deployment Platforms
- Vercel (recommended for Next.js)
- Netlify
- AWS Amplify
- Docker container

## Support & Documentation

- Next.js Docs: https://nextjs.org/docs
- Zustand Docs: https://github.com/pmndrs/zustand
- Tailwind CSS: https://tailwindcss.com
- Backend API Docs: See `swiftdrivebackend/README.md`

## License

SwiftDrive © 2024. All rights reserved.
