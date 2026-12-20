// Lazy firebase-admin handles, so importing a module never needs credentials (unit tests import pure modules only).
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

// firebase-functions makes its own named app ("__FIREBASE_FUNCTIONS_SDK__") when it checks a
// callable's sign-in, so "any app exists" is not enough: look for the default app by name.
// (Counting all apps left the default app missing in createFamily: "app/no-app", Dec 20, 2026.)
const DEFAULT_APP = '[DEFAULT]';

export function ensureApp(): void {
  if (!getApps().some((a) => a.name === DEFAULT_APP)) initializeApp();
}

export function db(): Firestore {
  ensureApp();
  return getFirestore();
}

export function adminAuth(): Auth {
  ensureApp();
  return getAuth();
}

export const REGION = 'us-central1';
