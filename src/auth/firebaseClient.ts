import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providerIds: string[];
}

function getEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key]?.trim() ?? '';
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    getEnv('VITE_FIREBASE_API_KEY') &&
      getEnv('VITE_FIREBASE_AUTH_DOMAIN') &&
      getEnv('VITE_FIREBASE_PROJECT_ID') &&
      getEnv('VITE_FIREBASE_APP_ID'),
  );
}

type FirebaseSdk = {
  appMod: typeof import('firebase/app');
  authMod: typeof import('firebase/auth');
};

let sdkPromise: Promise<FirebaseSdk> | null = null;
let cachedAuth: Auth | null = null;
let emulatorConnected = false;

function loadFirebaseSdk(): Promise<FirebaseSdk> {
  if (!sdkPromise) {
    sdkPromise = Promise.all([import('firebase/app'), import('firebase/auth')]).then(
      ([appMod, authMod]) => ({ appMod, authMod }),
    );
  }
  return sdkPromise;
}

async function ensureFirebaseAuth(): Promise<{ auth: Auth; authMod: typeof import('firebase/auth') } | null> {
  if (!isFirebaseConfigured()) return null;
  const { appMod, authMod } = await loadFirebaseSdk();
  if (cachedAuth) return { auth: cachedAuth, authMod };

  const existing = appMod.getApps();
  const app: FirebaseApp =
    existing.length > 0
      ? existing[0]!
      : appMod.initializeApp({
          apiKey: getEnv('VITE_FIREBASE_API_KEY'),
          authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
          projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
          storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
          messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
          appId: getEnv('VITE_FIREBASE_APP_ID'),
        });

  const auth = authMod.getAuth(app);
  const emulatorUrl = getEnv('VITE_FIREBASE_AUTH_EMULATOR_URL');
  if (emulatorUrl && !emulatorConnected) {
    try {
      authMod.connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
      emulatorConnected = true;
    } catch {
      // Ignore if already connected
    }
  }
  cachedAuth = auth;
  return { auth, authMod };
}

export function getFirebaseAuth(): Auth | null {
  return cachedAuth;
}

function toUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

export function subscribeAuthState(
  listener: (user: AuthUserSummary | null) => void,
): () => void {
  if (!isFirebaseConfigured()) {
    return () => {};
  }
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  void ensureFirebaseAuth()
    .then((loaded) => {
      if (cancelled || !loaded) return;
      unsubscribe = loaded.authMod.onAuthStateChanged(loaded.auth, (user) => {
        if (!cancelled) listener(toUserSummary(user));
      });
    })
    .catch(() => {
      if (!cancelled) listener(null);
    });
  return () => {
    cancelled = true;
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  const loaded = await ensureFirebaseAuth();
  const user = loaded?.auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const loaded = await ensureFirebaseAuth();
  if (!loaded) {
    throw new Error('Firebase Auth is not configured');
  }
  const provider = new loaded.authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await loaded.authMod.signInWithPopup(loaded.auth, provider);
  return toUserSummary(cred.user)!;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthUserSummary> {
  const loaded = await ensureFirebaseAuth();
  if (!loaded) {
    throw new Error('Firebase Auth is not configured');
  }
  const cred = await loaded.authMod.signInWithEmailAndPassword(loaded.auth, email.trim(), password);
  return toUserSummary(cred.user)!;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<AuthUserSummary> {
  const loaded = await ensureFirebaseAuth();
  if (!loaded) {
    throw new Error('Firebase Auth is not configured');
  }
  const cred = await loaded.authMod.createUserWithEmailAndPassword(
    loaded.auth,
    email.trim(),
    password,
  );
  const cleanedName = displayName?.trim().slice(0, 24);
  if (cleanedName) {
    await loaded.authMod.updateProfile(cred.user, { displayName: cleanedName });
  }
  return toUserSummary(cred.user)!;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const loaded = await ensureFirebaseAuth();
  if (!loaded) {
    throw new Error('Firebase Auth is not configured');
  }
  await loaded.authMod.sendPasswordResetEmail(loaded.auth, email.trim());
}

export async function signOutFirebase(): Promise<void> {
  const loaded = await ensureFirebaseAuth();
  if (!loaded) return;
  await loaded.authMod.signOut(loaded.auth);
}

export function mapFirebaseAuthError(err: unknown, locale: 'th' | 'en'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const en = locale === 'en';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return en ? 'Incorrect email or password.' : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
    case 'auth/email-already-in-use':
      return en ? 'This email is already registered.' : 'อีเมลนี้ถูกใช้งานแล้ว';
    case 'auth/weak-password':
      return en
        ? 'Password must be at least 6 characters.'
        : 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
    case 'auth/invalid-email':
      return en ? 'Please enter a valid email address.' : 'รูปแบบอีเมลไม่ถูกต้อง';
    case 'auth/popup-closed-by-user':
      return en ? 'Google sign-in popup was closed.' : 'ปิดหน้าต่างล็อกอิน Google ก่อนดำเนินการเสร็จ';
    case 'auth/popup-blocked':
      return en
        ? 'Sign-in popup was blocked by the browser. Please allow popups.'
        : 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปเพื่อเข้าสู่ระบบ';
    case 'auth/unauthorized-domain':
      return en
        ? 'This domain is not authorized in Firebase Auth settings.'
        : 'โดเมนนี้ยังไม่ได้เพิ่มใน Authorized Domains ของ Firebase Auth';
    case 'auth/too-many-requests':
      return en
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
    case 'auth/network-request-failed':
      return en
        ? 'Network error. Please check your internet connection.'
        : 'เชื่อมต่อเครือข่ายไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต';
    default:
      return err instanceof Error && err.message
        ? err.message
        : en
          ? 'Authentication failed. Please try again.'
          : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  }
}
