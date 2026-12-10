import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';

interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId?: string;
}

function readFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const authDomain =
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim() ||
    (projectId ? `${projectId}.firebaseapp.com` : '');
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim() || undefined;

  if (!apiKey || !projectId || apiKey.startsWith('MY_') || projectId.startsWith('MY_')) {
    return null;
  }
  return { apiKey, authDomain, projectId, appId };
}

export function isFirebaseConfigured(): boolean {
  return readFirebaseConfig() !== null;
}

let persistencePromise: Promise<void> | null = null;

async function getFirebaseAuthWithPersistence(): Promise<Auth> {
  const config = readFirebaseConfig();
  if (!config) {
    throw new Error('Firebase Authentication is not configured.');
  }
  const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(config);
  const auth = getAuth(app);
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fall back gracefully if browser storage is restricted
    });
  }
  await persistencePromise;
  return auth;
}

function mapFirebaseError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('An account with this email already exists.');
    case 'auth/invalid-email':
      return new Error('Please provide a valid email address.');
    case 'auth/weak-password':
      return new Error('Password must be at least 6 characters.');
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return new Error('Invalid email or password.');
    case 'auth/too-many-requests':
      return new Error('Too many login attempts. Please try again shortly.');
    case 'auth/popup-closed-by-user':
      return new Error('Google sign-in popup was closed before completion.');
    case 'auth/popup-blocked':
      return new Error('Sign-in popup was blocked by your browser. Please allow popups and retry.');
    case 'auth/cancelled-popup-request':
      return new Error('Sign-in request was cancelled. Please try again.');
    case 'auth/account-exists-with-different-credential':
      return new Error('An account already exists with this email using a different sign-in method.');
    case 'auth/network-request-failed':
      return new Error('Network error contacting Firebase Authentication. Check your connection.');
    case 'auth/user-disabled':
      return new Error('This account has been disabled.');
    case 'auth/operation-not-allowed':
      return new Error('This sign-in provider is not enabled in Firebase Authentication.');
    default:
      return err instanceof Error ? err : new Error('Firebase authentication failed.');
  }
}

export async function waitForRestoredFirebaseToken(): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const auth = await getFirebaseAuthWithPersistence();
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const user =
      auth.currentUser ??
      (await new Promise<User | null>((resolve) => {
        const timer = window.setTimeout(() => resolve(auth.currentUser), 4000);
        const unsub = onAuthStateChanged(
          auth,
          (u) => {
            window.clearTimeout(timer);
            unsub();
            resolve(u);
          },
          () => {
            window.clearTimeout(timer);
            unsub();
            resolve(null);
          }
        );
      }));
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function registerWithFirebase(
  email: string,
  password: string,
  username: string
): Promise<{ idToken: string }> {
  try {
    const auth = await getFirebaseAuthWithPersistence();
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (username.trim()) {
      await updateProfile(cred.user, { displayName: username.trim() });
    }
    const idToken = await cred.user.getIdToken(true);
    return { idToken };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function loginWithFirebaseEmail(
  email: string,
  password: string
): Promise<{ idToken: string }> {
  try {
    const auth = await getFirebaseAuthWithPersistence();
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const idToken = await cred.user.getIdToken();
    return { idToken };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function loginWithFirebaseGoogle(): Promise<{
  idToken: string;
  displayName: string | null;
}> {
  try {
    const auth = await getFirebaseAuthWithPersistence();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      displayName: cred.user.displayName,
    };
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function logoutFirebaseIfActive(): Promise<void> {
  if (!isFirebaseConfigured() || getApps().length === 0) return;
  try {
    await signOut(getAuth(getApp()));
  } catch {
    // Ignore sign-out errors on cleanup
  }
}
