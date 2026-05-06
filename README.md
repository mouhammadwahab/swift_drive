# Swift Drive (Flutter)

Car rental customer app. **Firebase is used only for authentication** (sign-in identity via Firebase Auth / Google). Everything else—profile, cars, bookings, chat, favorites, notifications list—goes through the **local Node API** and **MongoDB**.

## Architecture

| Concern | Where it lives |
|--------|----------------|
| Sign-in, session with Google / Firebase Auth | Firebase Auth |
| Customer profile, bookings, vehicles, chat, etc. | SwiftDrive backend (`swiftdrivebackend/backend`) + MongoDB |
| API authorization after login | JWT from `POST /api/users/auth/register` (Firebase UID exchange), stored client-side |

The app does **not** use Cloud Firestore, Realtime Database, or Firebase Storage for product data—only the Firebase Auth SDK on the client.

## Getting started

- Run the API from `swiftdrivebackend/backend` (see that folder’s README).
- Point the app at your API base URL (device/emulator: use machine LAN IP or `adb reverse`, not `localhost` on a physical phone).
- Flutter docs: [get started](https://docs.flutter.dev/get-started/codelab), [cookbook](https://docs.flutter.dev/cookbook).
