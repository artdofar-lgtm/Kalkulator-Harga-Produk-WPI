import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from './firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

function createGoogleProvider(forceConsent = false): GoogleAuthProvider {
  const p = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    p.addScope(scope);
  }
  p.setCustomParameters({
    prompt: forceConsent ? 'consent select_account' : 'select_account',
  });
  return p;
}

let isSigningIn = false;
// Google Sheets OAuth access token is cached strictly in memory (never in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

/**
 * Tracks the persisted Firebase Auth user (used for Cloud Firestore sync & Admin permissions)
 * as well as whether an in-memory Google Sheets OAuth access token is available.
 */
export const initAuth = (
  onSheetsAuthReady?: (user: User, token: string) => void,
  onSheetsAuthCleared?: () => void,
  onFirebaseUserChanged?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    onFirebaseUserChanged?.(user);
    if (user) {
      if (cachedAccessToken) {
        onSheetsAuthReady?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onSheetsAuthCleared?.();
      }
    } else {
      cachedAccessToken = null;
      onSheetsAuthCleared?.();
    }
  });
};

export function formatFirebaseAuthError(error: any): string {
  const code = String(error?.code || '');
  switch (code) {
    case 'auth/popup-blocked':
      return 'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login sebelumnya dibatalkan. Silakan klik Sign in with Google sekali lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi belum terdaftar di Firebase Auth. Silakan buka dari domain aplikasi resmi atau gunakan link Spreadsheet publik.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terputus saat menghubungi Google. Periksa jaringan lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode login Google belum aktif pada proyek Firebase.';
    default:
      return error?.message || 'Gagal masuk dengan akun Google.';
  }
}

function createCloudProvider(): GoogleAuthProvider {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({
    prompt: 'select_account',
  });
  return p;
}

/**
 * Fast 1-click Google Sign-In for Firebase Cloud Sync & Admin permissions
 * (does NOT request Google Sheets OAuth scopes, so it never triggers Workspace consent warnings).
 */
export const cloudSignIn = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const provider = createCloudProvider();
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error: any) {
    if (error?.code === 'auth/popup-closed-by-user') {
      throw error;
    }
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    isSigningIn = false;
  }
};

export const googleSignIn = async (
  forceConsent = false
): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const provider = createGoogleProvider(forceConsent);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Gagal mendapatkan token akses Google. Pastikan izin akun disetujui saat login.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    if (error?.code === 'auth/popup-closed-by-user') {
      throw error;
    }
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};
