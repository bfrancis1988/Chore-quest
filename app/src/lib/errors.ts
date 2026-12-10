// Friendly messages for callable / auth errors. Kid-facing copy stays gentle (no punishment words).

function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === 'string') return code.replace(/^functions\//, '');
  }
  return 'unknown';
}

export function errorCode(error: unknown): string {
  return codeOf(error);
}

export function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const m = (error as { message: unknown }).message;
    if (typeof m === 'string' && m.length > 0) return m;
  }
  return 'Something went wrong.';
}

/** Parent-facing message. */
export function friendlyError(error: unknown): string {
  switch (codeOf(error)) {
    case 'permission-denied':
      return 'That needs a parent. Check your PIN or sign in as a parent.';
    case 'resource-exhausted':
      return 'Too many tries. Please wait a few minutes and try again.';
    case 'failed-precondition':
      return messageOf(error);
    case 'invalid-argument':
      return messageOf(error);
    case 'not-found':
      return 'We could not find that. It may have expired.';
    case 'unavailable':
    case 'deadline-exceeded':
      return 'No connection right now. Please try again.';
    case 'unauthenticated':
      return 'Please sign in again.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return 'That email and password did not match.';
    case 'auth/email-already-in-use':
      return 'That email already has an account. Try signing in.';
    case 'auth/weak-password':
      return 'Please use a longer password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'That email does not look right.';
    case 'auth/network-request-failed':
      return 'No connection right now. Please try again.';
    default:
      return messageOf(error);
  }
}

/** Kid-facing message: always gentle, never blaming. */
export function kidFriendlyError(error: unknown): string {
  switch (codeOf(error)) {
    case 'unavailable':
    case 'deadline-exceeded':
      return 'The magic signal is weak. Try again in a moment!';
    case 'failed-precondition':
      return 'Not yet! Ask a grown-up for help.';
    default:
      return 'Oops, a little hiccup. Try again!';
  }
}
