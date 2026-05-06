# Swift Drive – MVC Architecture

This app is structured as **MVC (Model–View–Controller)** so the project stays clear and the APK stays smaller.

## Folder structure

```
lib/
├── main.dart                 # App entry, Firebase init, routes
├── firebase_options.dart     # Generated Firebase config
├── config/
│   └── routes.dart           # Route names (AppRoutes) and onGenerateRoute
├── models/                   # Data classes (no UI, no Firebase)
│   ├── user_model.dart
│   ├── car_model.dart
│   ├── booking_model.dart    # Includes BookingType enum
│   └── showroom_model.dart
├── services/                 # Data & auth (single place for Firebase)
│   ├── auth_service.dart    # Sign in, sign up, sign out, password reset
│   └── firestore_service.dart # Users, featured_cars, bookings
├── views/
│   ├── screens/             # Full screens (one file per screen)
│   │   ├── onboarding_screen.dart
│   │   ├── login_screen.dart
│   │   ├── signup_screen.dart
│   │   ├── home_screen.dart
│   │   └── ...
│   └── widgets/             # Reusable UI (e.g. BottomNavBar)
│       └── bottom_nav_bar.dart
```

## Responsibilities

- **Models**: Plain Dart classes; `fromMap` / `toMap` for Firestore. No Flutter, no Firebase.
- **Services**: All Firebase (Auth + Firestore) usage. Views and controllers call services only.
- **Views (screens/widgets)**: UI only. Use `AppRoutes` for navigation and services for data.
- **Config**: Central route names and `onGenerateRoute` so navigation is consistent.

## Navigation

Use named routes and `AppRoutes`:

- `Navigator.pushNamed(context, AppRoutes.login)`
- `Navigator.pushReplacementNamed(context, AppRoutes.home)`
- `Navigator.pushNamed(context, AppRoutes.carDetail, arguments: carData)`

Route definitions and arguments are in `config/routes.dart`.

## APK size

Unused dependencies were removed from `pubspec.yaml`:

- `firebase_database` (featured cars and app data use Firestore only)
- `firebase_storage` (not used)
- `image_picker` (not used)

Only `firebase_core`, `firebase_auth`, and `cloud_firestore` are kept for backend.
