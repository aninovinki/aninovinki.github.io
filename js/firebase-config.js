export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC_jWUMClaEb3bQfj9qrobv71RJK3cP4Kc',
  authDomain: 'aninovinki-cb5ef.firebaseapp.com',
  projectId: 'aninovinki-cb5ef',
  storageBucket: 'aninovinki-cb5ef.firebasestorage.app',
  messagingSenderId: '505382351262',
  appId: '1:505382351262:web:37fa3bbad6ea5851f2268f',
};

export function isFirebaseConfigured() {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.authDomain);
}
