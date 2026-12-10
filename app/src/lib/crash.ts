// Crash reporting: Crashlytics only (no Firebase Analytics, no tracking SDKs).
// We never set a user id or personal data on reports (child-directed app).

import { getCrashlytics, log, recordError as crashlyticsRecordError } from '@react-native-firebase/crashlytics';

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (typeof error === 'string') return new Error(error);
  try {
    return new Error(JSON.stringify(error));
  } catch {
    return new Error(String(error));
  }
}

/** Record a handled error. `context` is a short code-level label, never user data. */
export function recordError(error: unknown, context?: string): void {
  const err = toError(error);
  if (__DEV__) {
    console.warn(`[${context ?? 'error'}]`, err);
  }
  try {
    const crashlytics = getCrashlytics();
    if (context) log(crashlytics, context);
    crashlyticsRecordError(crashlytics, err, context);
  } catch {
    // Crashlytics unavailable (for example in a unit test or before native init): ignore.
  }
}

/** Breadcrumb for the next crash report. Keep it free of names and free text. */
export function breadcrumb(message: string): void {
  try {
    log(getCrashlytics(), message);
  } catch {
    // ignore
  }
}
