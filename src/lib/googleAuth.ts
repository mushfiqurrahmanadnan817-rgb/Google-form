import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from './firebase';

export const SCOPES = [
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

// Basic Firebase Auth provider (openid, email, profile) so ANY Google user can sign in
// without hitting unverified Google Workspace OAuth scope blocks.
const identityProvider = new GoogleAuthProvider();
identityProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory Google Workspace OAuth access token cache only
let cachedAccessToken: string | null = null;

export const initAuth = (
  onUserChange: (user: User | null, workspaceToken: string | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
    }
    onUserChange(user, cachedAccessToken);
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  const result = await signInWithPopup(auth, identityProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedAccessToken = credential.accessToken;
  }
  return { user: result.user, accessToken: cachedAccessToken };
};

export const connectGoogleFormsWorkspace = async (
  loginHint?: string | null
): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  const workspaceProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    workspaceProvider.addScope(scope);
  }
  workspaceProvider.setCustomParameters({
    ...(loginHint ? { login_hint: loginHint } : {}),
    prompt: 'consent select_account',
  });

  const result = auth.currentUser
    ? await reauthenticateWithPopup(auth.currentUser, workspaceProvider)
    : await signInWithPopup(auth, workspaceProvider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedAccessToken = credential.accessToken;
  }
  return { user: result.user, accessToken: cachedAccessToken };
};

export const formatGoogleAuthError = (err: unknown): string => {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: string }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (code === 'auth/popup-blocked') {
    return 'ব্রাউজার পপ-আপ ব্লক করেছে। অনুগ্রহ করে এই সাইটের জন্য পপ-আপ অনুমতি (Allow Pop-ups) দিয়ে আবার চেষ্টা করুন।';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google সাইন-ইন পপ-আপ বন্ধ করা হয়েছে। লগইন করতে আবার বাটনে ক্লিক করুন।';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'এই ডোমেইনটি Firebase Authentication-এ অনুমোদিত নয় (auth/unauthorized-domain)। Firebase Console-এর Authorized domains তালিকায় ডোমেইনটি যুক্ত করুন।';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Authentication-এ Google Sign-In সক্রিয় করা নেই (auth/operation-not-allowed)।';
  }
  if (code === 'auth/network-request-failed') {
    return 'ইন্টারনেট বা নেটওয়ার্ক সমস্যার কারণে সাইন-ইন করা যায়নি। পুনরায় চেষ্টা করুন।';
  }
  if (code === 'auth/user-mismatch') {
    return 'দয়া করে লগইনকৃত একই Google অ্যাকাউন্ট নির্বাচন করুন।';
  }
  if (msg.toLowerCase().includes('access_denied')) {
    return 'Google অ্যাকাউন্ট অ্যাক্সেস অনুমোদন করা হয়নি (access_denied)।';
  }
  return 'Google সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।';
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getFirebaseIdToken = async (): Promise<string | null> => {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
