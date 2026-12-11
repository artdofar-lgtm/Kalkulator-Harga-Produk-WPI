import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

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
// Access token is cached strictly in memory (never in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export function formatFirebaseAuthError(error: any): string {
  const code = String(error?.code || '');
  switch (code) {
    case 'auth/popup-blocked':
      return 'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini, atau gunakan sinkronisasi langsung dengan link Spreadsheet yang dibagikan publik.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login sebelumnya dibatalkan. Silakan klik Sign in with Google sekali lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi belum terdaftar di Firebase Auth. Anda tetap bisa menyinkronkan Spreadsheet publik (akses "Siapa saja yang memiliki link dapat melihat") langsung dengan menempelkan link di menu Acuan Harga → Bahan / Kertas.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terputus saat menghubungi Google. Periksa jaringan lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode login Google belum aktif pada proyek Firebase. Gunakan link Spreadsheet publik atau impor CSV di menu Bahan / Kertas.';
    default:
      return error?.message || 'Gagal masuk dengan akun Google.';
  }
}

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
        'Gagal mendapatkan token akses Google Sheets. Pastikan izin baca Google Sheets dicentang saat login.'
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
