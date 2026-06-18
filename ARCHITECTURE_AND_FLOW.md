# Swift Drive — AI-Based Car Rental System
## Architecture & End-to-End Flow (FYP Presentation)

> All diagrams below are written in **Mermaid**. To view/export them:
> - Paste into <https://mermaid.live> → export as PNG/SVG for slides, **or**
> - Open this file in VS Code with the *Markdown Preview Mermaid* extension, **or**
> - GitHub renders Mermaid automatically.

---

## 1. High-Level System Architecture

This is the **main diagram** to present — it shows every component, data store, and external service.

```mermaid
graph TB
    subgraph CLIENTS["👥 Client Applications"]
        MOBILE["📱 Flutter Mobile App<br/>(Customers)<br/>MVC + GetX"]
        ADMIN["🖥️ Admin Panel<br/>(Next.js)<br/>Platform Admins"]
        PORTAL["💻 Client Portal<br/>(Next.js)<br/>Customer Web"]
    end

    subgraph BACKEND["⚙️ Node.js / Express Backend  (REST + Socket.IO)"]
        direction TB
        API["REST API Layer<br/>Routes → Controllers"]
        RT["Realtime Layer<br/>Socket.IO (chat, analytics)"]
        SVC["Service Layer<br/>Auth · Booking · Payment ·<br/>Damage · Notifications · Analytics"]
        MW["Middleware<br/>JWT Auth · Rate-limit ·<br/>Helmet · Upload · Sanitize"]
    end

    subgraph AI["🤖 AI Service  (FastAPI / Python)"]
        GATE["Image Gates<br/>blank / blur / vehicle check<br/>(YOLOv8n COCO)"]
        DMG["Damage Detection<br/>YOLOv8 (best.pt)"]
        SAME["Same-Vehicle Verify<br/>ResNet18 embeddings"]
        CMP["Damage Compare<br/>pre vs post (IoU)"]
    end

    subgraph DATA["🗄️ Data Stores"]
        MONGO[("MongoDB<br/>Users, Vehicles, Bookings,<br/>Chat, Damage Reports")]
        REDIS[("Redis<br/>Cache · Sessions ·<br/>Realtime pub/sub")]
        CLOUD[("Cloudinary<br/>Vehicle & Inspection<br/>Images")]
    end

    subgraph EXT["🌐 External Services"]
        FIRE["Firebase Auth<br/>Sign-in identity"]
        STRIPE["Stripe<br/>Payments + Webhooks"]
        OSM["OpenStreetMap<br/>Maps / Geo"]
    end

    MOBILE -->|HTTPS REST + JWT| API
    ADMIN  -->|HTTPS REST + JWT| API
    PORTAL -->|HTTPS REST + JWT| API
    MOBILE -.->|WebSocket| RT

    API --> MW --> SVC
    RT --> SVC

    SVC -->|Mongoose| MONGO
    SVC -->|cache/pubsub| REDIS
    SVC -->|upload images| CLOUD
    SVC -->|verify token| FIRE
    SVC -->|charge / webhook| STRIPE

    SVC -->|POST /analyze /verify-same-vehicle /compare| GATE
    GATE --> DMG
    GATE --> SAME
    GATE --> CMP

    MOBILE -.->|sign-in| FIRE
    MOBILE -.->|payment sheet| STRIPE
    MOBILE -.->|tiles| OSM

    classDef client fill:#e3f2fd,stroke:#1565c0,color:#0d47a1;
    classDef backend fill:#ede7f6,stroke:#5e35b1,color:#311b92;
    classDef ai fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20;
    classDef data fill:#fff3e0,stroke:#ef6c00,color:#e65100;
    classDef ext fill:#fce4ec,stroke:#c2185b,color:#880e4f;

    class MOBILE,ADMIN,PORTAL client;
    class API,RT,SVC,MW backend;
    class GATE,DMG,SAME,CMP ai;
    class MONGO,REDIS,CLOUD data;
    class FIRE,STRIPE,OSM ext;
```

---

## 2. Backend Layered Architecture (Clean / MVC-style)

Shows how a request flows through the Node.js backend internally.

```mermaid
graph LR
    REQ["Incoming Request<br/>(Mobile / Web)"] --> R

    subgraph B["Express Backend"]
        direction TB
        R["Routes<br/>userAuth · booking · vehicle ·<br/>chat · payment · damage ·<br/>marketplace · driver · admin"]
        C["Controllers<br/>request/response handling"]
        S["Services<br/>business logic"]
        M["Models (Mongoose)<br/>User · Vehicle · Booking ·<br/>Payment · DamageReport ·<br/>Conversation · Message"]
    end

    R --> C --> S --> M
    M --> DB[("MongoDB")]
    S --> RED[("Redis")]
    S --> CL[("Cloudinary")]
    S --> AISVC["AI Service"]
    S --> PAY["Stripe"]

    classDef l fill:#ede7f6,stroke:#5e35b1,color:#311b92;
    class R,C,S,M l;
```

**Flutter app mirrors this layering (MVC + GetX):**
`View (screens/widgets)` → `Controller (GetX)` → `Repository` → `Service / Dio HTTP` → **Backend API**

---

## 3. User Roles & Capabilities

```mermaid
graph TD
    subgraph ROLES["System Actors"]
        CUST["🧑 Customer"]
        PROV["🏬 Service Provider / Showroom Owner"]
        DRV["🚗 Driver"]
        ADM["🛡️ Admin"]
    end

    CUST -->|browse, book, pay, chat,<br/>pre-rental inspection| SYS["Swift Drive Platform"]
    PROV -->|list vehicles, manage bookings,<br/>end-ride inspection, analytics| SYS
    DRV  -->|assigned trips, reviews| SYS
    ADM  -->|approve providers/vehicles,<br/>monitor bookings, dashboards| SYS

    classDef a fill:#e3f2fd,stroke:#1565c0;
    class CUST,PROV,DRV,ADM a;
```

---

## 4. Core End-to-End Flow — Booking + AI Damage Inspection

This is the **flagship workflow** of the project (the "AI" in AI-Based Car Rental).

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer (App)
    participant FB as Firebase Auth
    participant API as Node Backend
    participant DB as MongoDB
    participant AI as AI Service (YOLO/ResNet)
    participant CL as Cloudinary
    participant ST as Stripe
    actor P as Provider

    Note over C,FB: 1 — Authentication
    C->>FB: Sign in (Google / email)
    FB-->>C: Firebase ID token
    C->>API: POST /api/users/auth/register (exchange UID)
    API-->>C: JWT (used for all later calls)

    Note over C,DB: 2 — Browse & Book
    C->>API: GET /vehicles (search/filter)
    API->>DB: query available vehicles
    DB-->>API: vehicle list
    API-->>C: results
    C->>API: POST /bookings (create booking)
    API->>DB: save booking (status: pending)

    Note over C,ST: 3 — Payment
    C->>API: POST /payments (intent)
    API->>ST: create PaymentIntent
    ST-->>C: Stripe payment sheet
    C->>ST: confirm payment
    ST-->>API: webhook (payment succeeded)
    API->>DB: booking → confirmed

    Note over C,AI: 4 — PRE-rental Inspection (AI)
    C->>API: upload pre-rental photos
    API->>CL: store original images
    API->>AI: POST /analyze (each image)
    AI->>AI: gates (blank/blur/vehicle) → YOLO damage
    AI-->>API: detections + annotated image
    API->>CL: store annotated image
    API->>DB: save pre-rental DamageReport

    Note over P,AI: 5 — POST-rental Inspection (End ride)
    P->>API: upload post-rental photos
    API->>AI: POST /verify-same-vehicle (pre vs post sets)
    AI-->>API: same_car_score + verdict
    API->>AI: POST /analyze + /compare
    AI-->>API: new vs existing damages
    API->>DB: save post report + comparison

    Note over C,P: 6 — Settlement
    API->>DB: booking → completed
    API-->>C: final report (new damages, charges)
    API-->>P: payout / analytics update
```

---

## 5. Real-Time Chat Flow (Socket.IO)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    actor P as Provider
    participant WS as Socket.IO (Backend)
    participant DB as MongoDB
    participant RD as Redis

    C->>WS: connect (JWT auth)
    P->>WS: connect (JWT auth)
    C->>WS: sendMessage(conversationId, text)
    WS->>DB: persist Message + update Conversation
    WS->>RD: publish event
    WS-->>P: deliver message (real-time)
    WS-->>C: delivery ack
    P->>WS: read receipt
    WS-->>C: seen status
```

---

## 6. Technology Stack Summary

| Layer | Technology |
|-------|-----------|
| **Mobile App** | Flutter (Dart), GetX (state/nav), Dio (HTTP), Socket.IO client, flutter_map, flutter_stripe |
| **Web (Admin & Client Portal)** | Next.js (React), Tailwind CSS |
| **Backend** | Node.js, Express 5, Socket.IO, Mongoose |
| **AI Service** | Python, FastAPI/Flask, Ultralytics YOLOv8, ResNet18 (PyTorch), OpenCV, Pillow |
| **Database** | MongoDB (Mongoose ODM) |
| **Cache / Realtime** | Redis |
| **Image Storage** | Cloudinary |
| **Auth** | Firebase Auth (identity) + JWT (API authorization) |
| **Payments** | Stripe (PaymentIntents + Webhooks) |
| **Maps / Geo** | OpenStreetMap, Geolocator/Geocoding |

---

## 7. Key Architectural Highlights (talking points)

1. **Separation of concerns** — Firebase is used *only* for sign-in identity; all business data lives in MongoDB via the Node API. This keeps the system portable and vendor-neutral.
2. **AI as an independent microservice** — the damage-detection model (FastAPI + YOLOv8) is decoupled, so it can be scaled, swapped, or GPU-accelerated independently of the backend.
3. **Three AI capabilities working together** — (a) *image gates* reject bad photos, (b) *YOLOv8* detects damage, (c) *ResNet18* verifies the post-rental photos are the **same vehicle** before comparing — preventing fraud.
4. **Layered backend (Routes → Controllers → Services → Models)** keeps logic testable and maintainable.
5. **Real-time everywhere** — Socket.IO powers chat and live admin analytics, backed by Redis.
6. **Multi-client** — one backend serves a mobile app, an admin panel, and a customer web portal.