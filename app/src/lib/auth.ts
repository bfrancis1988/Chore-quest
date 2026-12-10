// Sign-in: Google, Sign in with Apple (iOS) and email/password for parents; anonymous sign-in
// for kid devices, which then pair with a 6-character code. Custom claims {fid, role, mid}
// come from Cloud Functions; after a callable answers `refreshToken: true` we force-refresh
// the ID token so the new claims apply.

import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  AppleAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  getIdTokenResult,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { setTokenRefresher } from './api';
import { recordError } from './crash';
import { firebaseAuth } from './firebase';
import { parseClaims, useSession } from './session';

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  GoogleSignin.configure(webClientId ? { webClientId } : {});
  googleConfigured = true;
}

async function applyUser(user: User | null, forceRefresh: boolean): Promise<void> {
  const session = useSession.getState();
  if (!user) {
    session.setSignedOut();
    return;
  }
  const token = await getIdTokenResult(user, forceRefresh);
  session.setUser(
    { uid: user.uid, isAnonymous: user.isAnonymous, emailVerified: user.emailVerified },
    parseClaims(token.claims),
  );
}

/** Force-refresh the ID token so new custom claims (fid, role, mid) apply. */
export async function refreshClaims(): Promise<void> {
  const user = firebaseAuth().currentUser;
  await applyUser(user, true);
}

/** Start listening for auth changes. Returns the unsubscribe function. */
export function startAuthListener(): () => void {
  configureGoogleSignIn();
  setTokenRefresher(refreshClaims);
  return onIdTokenChanged(firebaseAuth(), (user) => {
    applyUser(user, false).catch((e: unknown) => recordError(e, 'auth.applyUser'));
  });
}

// ---------- parents ----------

export async function signInWithGoogle(): Promise<boolean> {
  configureGoogleSignIn();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }
  const response = await GoogleSignin.signIn();
  if (response.type !== 'success') return false;
  const idToken = response.data.idToken;
  if (!idToken) throw new Error('Google did not return an ID token. Check EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.');
  await signInWithCredential(firebaseAuth(), GoogleAuthProvider.credential(idToken));
  return true;
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  return AppleAuthentication.isAvailableAsync();
}

/** Sign in with Apple (iOS). Uses a hashed nonce as Firebase requires. */
export async function signInWithApple(): Promise<boolean> {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
    await signInWithCredential(firebaseAuth(), AppleAuthProvider.credential(credential.identityToken, rawNonce));
    return true;
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);
}

export async function createAccountWithEmail(email: string, password: string): Promise<void> {
  await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth(), email.trim());
}

// ---------- kid devices ----------

/** Kid devices are anonymous Firebase users until redeemPairingCode adds {fid, role:'device'}. */
export async function signInDevice(): Promise<void> {
  const auth = firebaseAuth();
  if (auth.currentUser) return;
  await signInAnonymously(auth);
}

// ---------- sign out / delete ----------

export async function signOut(): Promise<void> {
  try {
    if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
  } catch (e: unknown) {
    recordError(e, 'auth.googleSignOut');
  }
  await firebaseSignOut(firebaseAuth());
}

/** After deleteFamily: remove the parent's own auth account too (may need a recent sign-in). */
export async function deleteOwnAccount(): Promise<void> {
  const user = firebaseAuth().currentUser;
  if (!user) return;
  try {
    await deleteUser(user);
  } catch (e: unknown) {
    recordError(e, 'auth.deleteUser');
    await signOut();
  }
}
