# SwiftDrive – Portal API Flows (Frontend Step-by-Step)

Last updated: 2026-04-19

This is a **frontend-oriented**, **step-by-step** guide for implementing:
- **Customer portal** (role: `customer`)
- **Service provider portal** (role: `service_provider`)
- **Admin portal** (role: `admin`)

It mirrors the current backend routes mounted in `backend/app.js`.

---

## 0) Global API rules (read once)

### Base URLs
- REST base: `http://<HOST>:<PORT>` (default port is `6000`)
- API prefix: `/api/...`
- Health checks:
  - `GET /` (basic server info)
  - `GET /health`

### Auth header (JWT)
Most protected routes require:

- `Authorization: Bearer <token>`

Tokens are issued by different flows (customer vs provider vs admin). The backend stores the token’s role in JWT as one of:
- `customer`
- `service_provider`
- `admin`

### Content types
- JSON endpoints: `Content-Type: application/json`
- File uploads: `multipart/form-data`

### Upload field names & limits (multer)
- Single image: field name **`image`** (used by `/api/damage/detect`)
- Multiple images: field name **`images`** (up to 10 files, **5MB** each)
  - Used by provider vehicle image uploads and inspections
- Chat upload: field name **`file`** (up to 5 files total per request, **10MB** each)

### Role gating
- `protect` middleware uses the JWT role.
- `authorize(...)` checks `req.userRole`.

---

## 1) Customer portal flow (`customer`)

> In this codebase, customer authentication is **Firebase-first** (frontend authenticates with Firebase), then the frontend calls the backend to create/update a profile and receive a backend JWT.

### 1.1 First-time login / token bootstrap
1) Customer signs in using Firebase in the frontend.
2) Frontend obtains Firebase UID (and basic profile data).
3) Call backend profile bootstrap:
   - `POST /api/users/profile`
   - Body includes `firebaseUid`, `email`, and optional profile fields.
4) Backend returns a **JWT** in response `data.token`.
5) Store the JWT (secure storage) and attach it to all subsequent API calls.

Optional “does a profile already exist?” check:
- `GET /api/users/profile/firebase/:firebaseUid`

### 1.2 Session restore (app start)
1) Read JWT from storage.
2) Fetch current profile:
   - `GET /api/users/me` (requires role `customer`)
3) If 401: token expired/invalid → repeat **1.1**.

### 1.3 Update profile / driver license
1) Update editable fields:
   - `PUT /api/users/profile`
2) Add/update driver license (marks license as unverified):
   - `PUT /api/users/driver-license`
3) Show customer statistics:
   - `GET /api/users/statistics`
4) Account deletion (deactivate):
   - `DELETE /api/users/account`

### 1.4 Booking flow (customer)
There are **two booking route groups** in this backend. For a beginner frontend developer, implement one flow consistently.

#### Option A (recommended): general booking routes
1) Check availability & pricing (public):
   - `POST /api/bookings/check-availability`
2) Create booking:
   - `POST /api/bookings` (requires role `customer`)
3) View my bookings:
   - `GET /api/bookings`
4) View booking details:
   - `GET /api/bookings/:id`
5) View booking summary:
   - `GET /api/bookings/:id/summary`
6) Cancel booking:
   - `PATCH /api/bookings/:id/cancel`

#### Option B: user-scoped booking routes
1) Create booking:
   - `POST /api/users/bookings` (requires role `customer`)
2) View booking history:
   - `GET /api/users/bookings`
3) View booking details:
   - `GET /api/users/bookings/:id`
4) Cancel booking:
   - `PUT /api/users/bookings/:id/cancel`
5) Booking statistics:
   - `GET /api/users/bookings/statistics`
6) Payment update (testing only):
   - `PUT /api/users/bookings/:id/payment`

### 1.5 Damage detection (customer usage)

#### Quick “detect from one image”
1) Customer uploads a single image:
   - `POST /api/damage/detect`
   - `multipart/form-data` with field: `image`
2) Backend returns detections + estimated cost.

#### Viewing a damage report (PDF)
If a booking has inspections and comparison completed:
- `GET /api/damage/report/:bookingId` → returns `application/pdf`

### 1.6 Chat (customer ↔ service provider)

#### REST (for lists and history)
1) Get or create a conversation (e.g., customer + provider):
   - `POST /api/chat/conversations`
2) List conversations:
   - `GET /api/chat/conversations`
3) Open a conversation:
   - `GET /api/chat/conversations/:id`
4) Load messages:
   - `GET /api/chat/conversations/:id/messages`
5) Search messages:
   - `GET /api/chat/conversations/:id/messages/search`
6) Unread count:
   - `GET /api/chat/unread-count`
7) Mark a conversation as read:
   - `PUT /api/chat/conversations/:id/mark-read`
8) Archive a conversation:
   - `PUT /api/chat/conversations/:id/archive`
9) Delete (leave) a conversation:
   - `DELETE /api/chat/conversations/:id`
10) Upload media (image/file):
   - `POST /api/chat/upload`
   - `multipart/form-data` with field: `file`

#### Real-time (Socket.IO)
1) Connect to Socket.IO with JWT:
   - Send token in `handshake.auth.token` (or `Authorization` header)
2) Join a conversation room:
   - emit: `join_conversation` with `conversationId`
3) Send messages:
   - emit: `send_message` with `{ conversationId, content, type }`
4) Typing indicators:
   - emit: `typing` / `stop_typing`
5) Read receipts:
   - emit: `mark_as_read` with `{ conversationId, messageIds }`
6) Edit/Delete messages:
   - emit: `edit_message` / `delete_message`

Backend-emitted events you should handle in UI:
- `new_message`
- `new_message_notification`
- `message_sent`
- `messages_read`
- `message_deleted`, `message_deleted_for_me`
- `message_edited`
- `user_typing`, `user_stop_typing`
- `user_status`

---

## 2) Service provider portal flow (`service_provider`)

### 2.1 Signup → login → session
1) Provider signs up:
   - `POST /api/service-providers/signup`
2) Provider logs in:
   - `POST /api/service-providers/login`
3) Store JWT from response `data.token`.
4) Provider logs out (token removal is still required on client side):
   - `POST /api/service-providers/logout`

### 2.2 Provider profile & settings
1) View profile:
   - `GET /api/service-providers/profile`
2) Update profile:
   - `PUT /api/service-providers/profile`
3) Change password:
   - `PUT /api/service-providers/change-password`
4) Update bank details:
   - `PUT /api/service-providers/bank-details`
5) Provider dashboard:
   - `GET /api/service-providers/dashboard`

### 2.3 Verification (document submission) + admin approval
Provider verification states (model-driven):
- `pending` → just registered
- `under_review` → provider submitted docs
- `verified` → admin approved
- `rejected` → admin rejected
- `suspended` → admin suspended

Step-by-step:
1) After signup, show `verificationStatus` returned by login/signup.
2) Provider uploads documents **somewhere** (Cloudinary/S3/etc) and obtains URLs.
3) Provider submits document URLs:
   - `PUT /api/service-providers/verification/documents`
4) Provider waits until admin updates status (see Admin portal section).
5) After admin verifies the provider, provider signs agreement:
   - `POST /api/service-providers/agreement/sign`

### 2.4 Vehicle management (including uploads)
> All vehicle endpoints are mounted under `/api/service-providers/vehicles` and require `service_provider` JWT.

1) Add vehicle (can include images):
   - `POST /api/service-providers/vehicles`
   - `multipart/form-data` with images field: `images`
   - Backend message indicates: “Pending admin approval”.
2) List vehicles (filters/pagination available via query params):
   - `GET /api/service-providers/vehicles`
3) Get vehicle detail:
   - `GET /api/service-providers/vehicles/:id`
4) Update vehicle:
   - `PUT /api/service-providers/vehicles/:id`
5) Delete vehicle:
   - `DELETE /api/service-providers/vehicles/:id`
6) Toggle availability:
   - `PATCH /api/service-providers/vehicles/:id/availability`
7) Update pricing:
   - `PATCH /api/service-providers/vehicles/:id/pricing`
8) Add more images:
   - `POST /api/service-providers/vehicles/:id/images` (multipart `images`)
9) Delete one image:
   - `DELETE /api/service-providers/vehicles/:id/images/:imageId`
10) Per-vehicle statistics:
   - `GET /api/service-providers/vehicles/:id/statistics`
11) Fleet summary:
   - `GET /api/service-providers/vehicles/summary`

### 2.5 Booking management (provider side)
1) List provider bookings:
   - `GET /api/service-providers/bookings`
2) Booking statistics:
   - `GET /api/service-providers/bookings/statistics`
3) Confirm a booking:
   - `PATCH /api/service-providers/bookings/:id/confirm`
4) Reject a booking:
   - `PATCH /api/service-providers/bookings/:id/reject`
5) Start booking (mark active):
   - `PATCH /api/service-providers/bookings/:id/start`
6) Complete booking:
   - `PATCH /api/service-providers/bookings/:id/complete`

### 2.6 Pre/post rental inspection (damage detection)
> Intended flow: provider uploads inspection images for a booking, backend runs AI detection, then compares pre vs post damages.

1) Pre-rental inspection:
   - `POST /api/damage/pre-rental/:bookingId` (multipart `images`)
2) Post-rental inspection:
   - `POST /api/damage/post-rental/:bookingId` (multipart `images`)
3) Get comparison JSON:
   - `GET /api/damage/comparison/:bookingId`
4) Download PDF report:
   - `GET /api/damage/report/:bookingId`

Important note (current code):
- These routes use `authorize('admin', 'serviceProvider')`, but JWT role for providers is `service_provider`.
- If providers cannot access these routes, you likely need to align the authorize role string.

---

## 3) Admin portal flow (`admin`)

### 3.1 Admin auth
1) Admin logs in:
   - `POST /api/admin/auth/login`
2) Store JWT from response `data.token`.
3) Load admin profile:
   - `GET /api/admin/auth/profile`
4) Logout:
   - `POST /api/admin/auth/logout`

### 3.2 Provider verification & management
1) List service providers (supports filters like verificationStatus, businessType, search, paging):
   - `GET /api/admin/service-providers`
2) View service provider detail:
   - `GET /api/admin/service-providers/:id`
3) Verification dashboard:
   - `GET /api/admin/service-providers/statistics/verification`
4) Approve provider:
   - `PUT /api/admin/service-providers/:id/verify`
5) Reject provider:
   - `PUT /api/admin/service-providers/:id/reject` (body includes `reason`)
6) Suspend provider:
   - `PUT /api/admin/service-providers/:id/suspend` (body includes `reason`)
7) Reactivate provider:
   - `PUT /api/admin/service-providers/:id/reactivate`

### 3.3 Agreement management
1) Set agreement document URL/version for a provider:
   - `PUT /api/admin/service-providers/:id/agreement`
2) Provider later signs agreement:
   - `POST /api/service-providers/agreement/sign`

### 3.4 Sales analytics
1) Sales summary across all providers:
   - `GET /api/admin/analytics/service-providers/sales`
2) Sales summary for one provider:
   - `GET /api/admin/analytics/service-providers/:id/sales`

---

## 4) Gaps to be aware of (current backend)

These are behaviors implied by controllers/models but **not exposed as routes yet** (so a frontend dev can’t implement them purely via REST without adding APIs or using DB/admin tools):

1) **Public vehicle browsing**
- The only vehicle routes currently mounted are provider-protected (`/api/service-providers/vehicles`).

2) **Admin vehicle approval**
- Bookings require vehicles to be approved in some places (e.g., `approvalStatus === 'approved'`), but no admin endpoints exist yet to approve/reject vehicles.

If you want, I can add the missing minimal endpoints later (after you approve the exact UX you want).
