/**
 * Firebase Auth for web (customer portal sign-up / same backend as mobile).
 * Uses the same Swift Drive web app config as the Flutter app.
 */
import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    'AIzaSyBLn5jEXSP6klMRloiU4nUENJHHtTAefHs',
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    '1:320932095470:web:9b3401bebd6cf002169aff',
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '320932095470',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'swift-drive-6056f',
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    'swift-drive-6056f.firebaseapp.com',
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    'swift-drive-6056f.firebasestorage.app',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-6WJJSJDCQF',
};

let app;

export function getFirebaseApp() {
  if (!getApps().length) {
    app = initializeApp(firebaseConfig);
  }
  return app || getApps()[0];
}

export function getFirebaseAuth() {
  return getAuth(getFirebaseApp());
}
