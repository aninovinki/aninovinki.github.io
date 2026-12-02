import { FIREBASE_CONFIG, isFirebaseConfigured } from './firebase-config.js?v=13';
import {
  userList, mergeRemoteList, onListChange,
  userProfile, mergeRemoteProfile, onProfileChange,
} from './storage.js?v=13';

const FB_VER = '11.0.2';
const FB_BASE = `https://www.gstatic.com/firebasejs/${FB_VER}`;

let fb = null;
let currentUser = null;
let saveTimer = null;
let statusListener = null;
let listUpdatedListener = null;

function notifyStatus(state) {
  if (statusListener) statusListener(state);
}

export function getAuthState() {
  return {
    configured: isFirebaseConfigured(),
    user: currentUser,
  };
}

export function onAuthStatusChange(cb) {
  statusListener = cb;
}

export function onCloudListSynced(cb) {
  listUpdatedListener = cb;
}

function translateAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/invalid-email': 'Некорректный формат электронной почты.',
    'auth/user-not-found': 'Пользователь с такой почтой не найден.',
    'auth/wrong-password': 'Неверный пароль.',
    'auth/invalid-credential': 'Неверная почта или пароль.',
    'auth/email-already-in-use': 'Эта почта уже зарегистрирована — попробуйте войти.',
    'auth/weak-password': 'Пароль слишком короткий (нужно минимум 6 символов).',
    'auth/popup-closed-by-user': 'Окно входа Google было закрыто.',
    'auth/unauthorized-domain': 'Домен не добавлен в Firebase Authentication → Authorized domains.',
    'auth/network-request-failed': 'Нет соединения с сервером Firebase.',
  };
  return map[code] || err?.message || 'Ошибка авторизации.';
}

async function loadFirebase() {
  if (fb) return fb;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${FB_BASE}/firebase-app.js`),
    import(`${FB_BASE}/firebase-auth.js`),
    import(`${FB_BASE}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(FIREBASE_CONFIG);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);
  fb = { app, auth, db, authMod, fsMod };
  return fb;
}

async function pullAndMergeCloud(uid) {
  if (!fb) return;
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    const snap = await fb.fsMod.getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      let changed = false;
      if (data?.items) {
        mergeRemoteList(data.items);
        changed = true;
      }
      if (data?.profile) {
        if (mergeRemoteProfile(data.profile)) changed = true;
      }
      if (changed && listUpdatedListener) listUpdatedListener();
    }
    // Отправляем объединённый список и персонализацию обратно в облако
    await pushCloudNow(uid);
  } catch (err) {
    notifyStatus({ configured: true, user: currentUser, sync: 'error', error: err.message });
  }
}

async function pushCloudNow(uid) {
  if (!fb || !uid) return;
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    await fb.fsMod.setDoc(ref, {
      items: userList,
      profile: userProfile,
      updatedAt: Date.now(),
    }, { merge: true });
    notifyStatus({ configured: true, user: currentUser, sync: 'synced' });
  } catch (err) {
    notifyStatus({ configured: true, user: currentUser, sync: 'error', error: err.message });
  }
}

function scheduleCloudPush() {
  if (!currentUser || !fb) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    pushCloudNow(currentUser.uid);
  }, 650);
}

export async function initAuth() {
  onListChange(scheduleCloudPush);
  onProfileChange(scheduleCloudPush);

  if (!isFirebaseConfigured()) {
    notifyStatus({ configured: false, user: null, sync: 'local' });
    return;
  }

  try {
    const { auth, authMod } = await loadFirebase();
    authMod.onAuthStateChanged(auth, async user => {
      currentUser = user ? {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'Пользователь',
        photoURL: user.photoURL || '',
      } : null;

      notifyStatus({ configured: true, user: currentUser, sync: currentUser ? 'syncing' : 'idle' });
      if (currentUser) {
        await pullAndMergeCloud(currentUser.uid);
      }
    });
  } catch (err) {
    notifyStatus({ configured: true, user: null, sync: 'error', error: translateAuthError(err) });
  }
}

export async function loginWithEmail(email, password) {
  const { auth, authMod } = await loadFirebase();
  try {
    await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (err) {
    throw new Error(translateAuthError(err));
  }
}

export async function registerWithEmail(email, password, name = '') {
  const { auth, authMod } = await loadFirebase();
  try {
    const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await authMod.updateProfile(cred.user, { displayName: name.trim() });
    }
  } catch (err) {
    throw new Error(translateAuthError(err));
  }
}

export async function loginWithGoogle() {
  const { auth, authMod } = await loadFirebase();
  try {
    const provider = new authMod.GoogleAuthProvider();
    await authMod.signInWithPopup(auth, provider);
  } catch (err) {
    throw new Error(translateAuthError(err));
  }
}

export async function logoutAccount() {
  if (!fb) return;
  await fb.authMod.signOut(fb.auth);
}

export async function forceSyncNow() {
  if (currentUser) await pullAndMergeCloud(currentUser.uid);
}
