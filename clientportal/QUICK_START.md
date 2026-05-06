# Refactored Project - Quick Start Guide

## What Changed?

### ✅ No More Axios
- Removed dependency
- Uses native fetch API
- All calls go through `/api/` routes

### ✅ Session-Based Auth
- Tokens stored in HTTP-only cookies + sessionStorage
- Server can access cookies via Next.js
- Secure and production-ready

### ✅ Modular Components
- Small, focused files
- Easy to read and modify
- Reusable across app

### ✅ Latest Next.js Patterns
- App Router with 'use client'
- Server-side middleware for protection
- API routes for backend communication

---

## File Organization

### When You Want to... → Go to This File

| Task | File |
|------|------|
| Make API call | `src/lib/apiClient.js` |
| Manage auth state | `src/store/authStore.js` |
| Create form | `src/components/Form/FormInputs.js` |
| Add button | `src/components/Button.js` |
| Show error | `src/components/Alert.js` |
| Upload images | `src/components/ImageUploader.js` |
| Create new page | `src/app/newpage/page.js` |
| Add API endpoint | `src/app/api/endpoint/route.js` |
| Protect route | `src/middleware.js` |

---

## Common Tasks

### Task 1: Add New API Endpoint

**Step 1:** Check if endpoint exists in `src/lib/apiClient.js`
```javascript
// If not, add it
export const newAPI = {
  getData: () => apiFetch('/new-endpoint', { method: 'GET' }),
};
```

**Step 2:** Create API route at `src/app/api/new-endpoint/route.js`
```javascript
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const token = getToken(request);
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  
  // Forward to backend
  const response = await fetch(`${BACKEND_URL}/new-endpoint`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await response.json();
  return NextResponse.json(data);
}
```

**Step 3:** Use in component
```javascript
import { newAPI } from '@/lib/apiClient';

const response = await newAPI.getData();
```

### Task 2: Create a New Form

**Step 1:** Create component file
```javascript
// src/components/MyForm.js
'use client';

import { FormInput, FormTextarea } from '@/components/Form/FormInputs';
import { Button } from '@/components/Button';
import { useState } from 'react';

export function MyForm({ onSubmit }) {
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const newErrors = {};
    // Add validation
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onSubmit(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <FormInput label="Name" name="name" onChange={handleChange} error={errors.name} />
      <FormTextarea label="Description" name="description" onChange={handleChange} />
      <Button type="submit">Submit</Button>
    </form>
  );
}
```

**Step 2:** Use in page
```javascript
import { MyForm } from '@/components/MyForm';

export default function Page() {
  const handleSubmit = (data) => {
    console.log(data);
    // Send to API
  };

  return <MyForm onSubmit={handleSubmit} />;
}
```

### Task 3: Protected Page

**Step 1:** Create page with 'use client'
```javascript
// src/app/protected-page/page.js
'use client';

import { useAuthStore } from '@/store/authStore';
import { useEffect } from 'react';
import { Spinner } from '@/components/Spinner';

export default function ProtectedPage() {
  const { isAuthenticated, initializeAuth } = useAuthStore();

  useEffect(() => {
    initializeAuth();
  }, []);

  if (!isAuthenticated) {
    return <Spinner />;
  }

  return <div>Protected Content Here</div>;
}
```

**Step 2:** Add to middleware
```javascript
// src/middleware.js
const protectedRoutes = ['/dashboard', '/profile', '/protected-page'];
```

### Task 4: Show Loading State

```javascript
import { Button } from '@/components/Button';
import { useState } from 'react';

export function MyComponent() {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await someAsyncOperation();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button loading={loading} onClick={handleClick}>
      Click Me
    </Button>
  );
}
```

### Task 5: Show Alert/Notification

```javascript
import { Alert } from '@/components/Alert';
import { useState } from 'react';

export function MyComponent() {
  const [alert, setAlert] = useState(null);

  const handleSuccess = () => {
    setAlert({ type: 'success', message: 'Done!' });
  };

  return (
    <>
      {alert && (
        <Alert
          type={alert.type}
          message={alert.message}
          onClose={() => setAlert(null)}
          autoClose={true}
          duration={3000}
        />
      )}
      <button onClick={handleSuccess}>Show Alert</button>
    </>
  );
}
```

---

## Debug Checklist

Before asking for help:

- [ ] Is backend running on `http://localhost:6000`?
- [ ] Are .env variables correct?
- [ ] Did you import correct component/store?
- [ ] Does form have `onSubmit` handler?
- [ ] Is state being updated correctly? (check React DevTools)
- [ ] Are API endpoints returning expected data? (check Network tab)
- [ ] Did you call `initializeAuth()` on protected pages?
- [ ] Is error handling in place?

---

## File Sizes

- ✅ Components: 30-100 lines each
- ✅ Pages: 50-150 lines each
- ✅ Stores: 150-200 lines each
- ✅ All code is clean and readable

---

## When to Use What

### FormInputs.js Components
```javascript
// Single field
<FormInput label="Name" name="name" onChange={handleChange} />
<FormInput label="Email" name="email" type="email" />
<FormInput label="Password" name="password" type="password" />

// Multiple lines
<FormTextarea label="Notes" name="notes" rows={4} />

// Dropdown
<FormSelect label="Country" name="country" options={countries} />

// Checkbox
<FormCheckbox label="Agree" name="agree" onChange={handleChange} />
```

### Button Variants
```javascript
<Button variant="primary">Primary</Button>      {/* Blue */}
<Button variant="secondary">Secondary</Button>  {/* Gray */}
<Button variant="danger">Delete</Button>        {/* Red */}
<Button variant="ghost">Cancel</Button>         {/* Transparent */}
```

### Button Sizes
```javascript
<Button size="sm">Small</Button>        {/* px-3 py-1 text-sm */}
<Button size="md">Medium</Button>       {/* px-4 py-2 text-base */}
<Button size="lg">Large</Button>        {/* px-6 py-3 text-lg */}
```

---

## Common Patterns to Remember

### Always validate before submitting
```javascript
const validate = () => {
  const newErrors = {};
  if (!email) newErrors.email = 'Email required';
  if (password.length < 8) newErrors.password = 'Min 8 chars';
  setErrors(newErrors);
  return Object.keys(newErrors).length === 0;
};
```

### Always clear errors on change
```javascript
const handleChange = (e) => {
  setFormData({ ...formData, [e.target.name]: e.target.value });
  if (errors[e.target.name]) {
    setErrors({ ...errors, [e.target.name]: '' });
  }
};
```

### Always handle async errors
```javascript
const handleSubmit = async () => {
  try {
    const result = await apiCall();
    if (result.success) {
      // Show success
    } else {
      setAlert({ type: 'error', message: result.message });
    }
  } catch (error) {
    setAlert({ type: 'error', message: 'An error occurred' });
  }
};
```

---

## Deploy Checklist

- [ ] All API endpoints tested
- [ ] All forms validated
- [ ] Protected routes working
- [ ] Error handling complete
- [ ] Styling looks good on mobile
- [ ] Environment variables set
- [ ] Backend is running
- [ ] No console errors

**Ready to deploy!**

### View Bookings
- Left sidebar shows all your bookings
- Click any booking to see details
- Displays vehicle info, dates, status, price

### Submit Pre-Rental Inspection
- When booking status is **"confirmed"**
- Upload 1-10 vehicle photos
- Enter current mileage
- Enter fuel level
- Add notes (optional)
- Click **"Submit Inspection"**

### Submit Post-Rental Inspection
- When booking status is **"active"**
- Upload 1-10 return vehicle photos
- Enter mileage and fuel level
- AI compares with pre-rental inspection
- System auto-detects new damages
- View damage comparison report

### View Inspection Images
- Scroll to inspection section
- See thumbnails of uploaded images
- Click images to view full size
- Count shows total uploaded images

## 👤 Profile Management

### Visit Profile Page
1. Click **"Profile"** in navigation bar
2. Or navigate to **http://localhost:3000/profile**

### Update Personal Information
1. Click **"Personal Info"** tab
2. Edit fields:
   - First Name
   - Last Name
   - Phone Number
   - City
   - Country
3. Click **"Update Profile"**
4. See success notification

### Add Driver License
1. Click **"Driver License"** tab
2. Fill in:
   - License Number
   - Expiry Date
   - Issuing Country
3. Click **"Update License Information"**
4. License info saved for verification

## 📁 Project Structure

```
src/
├── app/
│   ├── page.js                 # Home (redirects to login/dashboard)
│   ├── login/page.js           # Login/Signup page
│   ├── dashboard/page.js       # Main dashboard
│   └── profile/page.js         # Profile settings
├── components/
│   ├── Navbar.js               # Navigation bar
│   ├── ProtectedRoute.js       # Route protection
│   ├── ImageUploader.js        # Image upload component
│   └── InspectionForm.js       # Inspection form
├── lib/
│   ├── api.js                  # API client
│   ├── auth.js                 # Auth utilities
│   └── hooks.js                # Custom hooks
└── store/
    ├── authStore.js            # Auth state (Zustand)
    └── bookingStore.js         # Booking state (Zustand)
```

## 🔌 API Integration

### Backend Requirements
- Backend must be running on **http://localhost:6000**
- API endpoints must match SwiftDrive backend

### Key Endpoints Used
```
POST   /users/profile                    - Login/Create account
GET    /users/me                         - Get current user
PUT    /users/profile                    - Update profile
GET    /bookings                         - Get user bookings
POST   /damage-detection/inspections/... - Submit inspection
```

## 🎨 Customization

### Change Primary Color
Edit color classes from `blue-600` to your color:
```javascript
// Example: Change to green
className="bg-blue-600"  →  className="bg-green-600"
className="text-blue-600" →  className="text-green-600"
```

### Change Company Name
Edit in Navbar component:
```javascript
<Link href="/dashboard" className="text-2xl font-bold text-blue-600">
  SwiftDrive  <!-- Change this -->
</Link>
```

### Add New Page
1. Create folder: `src/app/new-page/`
2. Create file: `src/app/new-page/page.js`
3. Use ProtectedRoute wrapper if needed

## 🐛 Troubleshooting

### "Cannot find module" error
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### API connection error
1. Check backend is running: `http://localhost:6000/health`
2. Verify `.env.local` API URL is correct
3. Check CORS settings on backend

### Login not working
1. Verify backend is running
2. Check `.env.local` configuration
3. Check browser console for errors (F12)
4. Try signing up as new user

### Images not uploading
1. Check file size (max 5MB)
2. Verify file format (JPEG, PNG, GIF, WebP)
3. Check Cloudinary credentials on backend
4. Check browser console for upload errors

## 📝 File Reference

| File | Purpose |
|------|---------|
| `src/app/layout.js` | Root layout with providers |
| `src/app/page.js` | Home redirect page |
| `src/app/login/page.js` | Login/Signup form |
| `src/app/dashboard/page.js` | Main dashboard |
| `src/app/profile/page.js` | Profile settings |
| `src/lib/api.js` | API client with interceptors |
| `src/lib/auth.js` | Auth utilities and storage |
| `src/lib/hooks.js` | Custom React hooks |
| `src/store/authStore.js` | Auth state (Zustand) |
| `src/store/bookingStore.js` | Booking state (Zustand) |
| `src/components/Navbar.js` | Navigation component |
| `src/components/ProtectedRoute.js` | Route protection wrapper |
| `src/components/ImageUploader.js` | Image upload component |
| `src/components/InspectionForm.js` | Inspection form |

## 🚀 Next Steps

1. **Test Authentication**
   - Sign up with test account
   - Verify login works
   - Check dashboard loads

2. **Test Image Upload**
   - Create test booking in backend
   - Upload inspection images
   - Verify images display

3. **Customize**
   - Change colors/theme
   - Add your logo
   - Modify text/labels

4. **Deploy**
   - Build for production: `npm run build`
   - Deploy to Vercel, Netlify, or other platform
   - Configure production environment variables

## 📞 Support

- Check `SETUP_GUIDE.md` for detailed setup
- Check `API_INTEGRATION.md` for API details
- Review backend README: `swiftdrivebackend/README.md`
- Check Postman collection for API examples

## ✅ What's Included

✅ Complete authentication system
✅ Protected routes with auto-redirect
✅ Dashboard with booking management
✅ Image upload with preview
✅ Pre-rental & post-rental inspections
✅ Profile settings & driver license
✅ Responsive mobile design
✅ Error handling & notifications
✅ API integration with interceptors
✅ State management with Zustand

## 🎯 Features Ready to Use

1. **Login/Signup** - Email-based authentication
2. **Dashboard** - View all bookings
3. **Inspections** - Upload vehicle photos
4. **Image Gallery** - View inspection images
5. **Profile** - Update personal info
6. **Responsive** - Works on mobile/tablet/desktop
7. **Notifications** - Real-time error/success messages
8. **Protected Routes** - Auto-login redirect

---

**You're all set! Start developing with `npm run dev`** 🎉
