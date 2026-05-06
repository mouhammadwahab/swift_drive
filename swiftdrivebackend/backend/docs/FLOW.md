# SwiftDrive – Refined Backend Flow & Requirements

This document defines the **roles**, **module boundaries**, and the **end-to-end flow** for your system:
- Customer uses **Flutter app**
- Rent-a-car owner uses **Owner/Provider portal** (role: `service_provider`)
- Admin uses **Admin portal** (role: `admin`)
- AI service generates **damage reports**

## Roles

### 1) Customer (`customer`)
- Browse vehicles
- Create bookings
- Pay
- View booking status, invoices/receipts, and damage reports

### 2) Rent-a-car owner / provider (`service_provider`)
- Registers company + business details
- Submits verification documents
- Waits for admin approval
- Signs agreement
- Adds vehicles (pending admin approval)
- Manages bookings and sees sales

### 3) Admin (`admin`)
- Approves/rejects providers
- Suspends/reactivates providers
- Publishes agreement doc/version
- Views sales analytics and graphs per provider

## Core State Machines

### A) Provider Verification State (`ServiceProvider.verification.status`)
- `pending` → just registered
- `under_review` → documents submitted
- `verified` → admin approved
- `rejected` → admin rejected (must resubmit docs)
- `suspended` → admin suspended

Minimum rules:
- Only admin can set `verified/rejected/suspended`.
- Provider can move `pending/rejected` → `under_review` by submitting documents.

### B) Provider Agreement State (`ServiceProvider.agreement.status`)
- `pending`
- `signed`

Minimum rules:
- Provider can sign only after verification is `verified`.
- Admin can set agreement metadata (document URL/version) at any time.

## Required Flows (Backend)

### 1) Provider onboarding (owner portal)
1. Provider registers: `POST /api/service-providers/signup`
2. Provider submits verification docs: `PUT /api/service-providers/verification/documents`
3. Admin reviews and approves/rejects:
   - Approve: `PUT /api/admin/service-providers/:id/verify`
   - Reject: `PUT /api/admin/service-providers/:id/reject`
4. Admin sets agreement doc/version (optional but recommended):
   - `PUT /api/admin/service-providers/:id/agreement`
5. Provider signs agreement:
   - `POST /api/service-providers/agreement/sign`

### 2) Vehicle listing
- Provider adds vehicle: `POST /api/service-providers/vehicles`
- Vehicle remains `approvalStatus=pending` until approved by admin (admin endpoints can be added similarly to provider approval).

### 3) Booking + payment
- Customer checks availability: `POST /api/bookings/check-availability`
- Customer creates booking: `POST /api/bookings`
- Provider confirms/rejects/start/complete booking:
  - `PATCH /api/service-providers/bookings/:id/confirm`
  - `PATCH /api/service-providers/bookings/:id/reject`
  - `PATCH /api/service-providers/bookings/:id/start`
  - `PATCH /api/service-providers/bookings/:id/complete`

### 4) Damage detection report (AI)
- Backend receives inspection images, calls AI service, stores results, and produces downloadable report.
- (Implementation details depend on which inspection schema you finalize.)

### 5) Admin sales analytics (graphs)
- Sales table for all providers:
  - `GET /api/admin/analytics/service-providers/sales?startDate=...&endDate=...`
- Sales summary + timeseries for a single provider:
  - `GET /api/admin/analytics/service-providers/:id/sales?startDate=...&endDate=...&groupBy=day|week|month`

Notes:
- Analytics uses `Payment` documents with `status=completed`.

## Folder structure conventions (backend)

- `src/controllers/admin/*` → admin-only controllers
- `src/routes/admin/*` → admin-only routes
- `src/controllers/*` (non-admin) → customer + provider APIs
- `src/models/*` → Mongo models
- `src/middlewares/*` → auth, upload, etc.

## Minimum requirements checklist

- Provider cannot be treated as “active marketplace owner” until:
  - verification = `verified`
  - agreement = `signed`
- Admin can:
  - list providers by verification status
  - approve/reject/suspend/reactivate
  - see sales per provider and overall

