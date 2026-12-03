import { FIREBASE_CONFIG, isFirebaseConfigured } from './firebase-config.js?v=36';
import {
  userList, mergeRemoteList, onListChange,
  userProfile, mergeRemoteProfile, onProfileChange,
} from './storage.js?v=36';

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
    'auth/missing-email': 'Введите электронную почту.',
    'auth/missing-password': 'Введите пароль.',
    'auth/user-not-found': 'Пользователь с такой почтой не найден.',
    'auth/wrong-password': 'Неверный пароль.',
    'auth/invalid-credential': 'Неверная почта или пароль.',
    'auth/email-already-in-use': 'Эта почта уже зарегистрирована — попробуйте войти.',
    'auth/weak-password': 'Пароль слишком короткий (нужно минимум 6 символов).',
    'auth/popup-closed-by-user': 'Окно входа через Google было закрыто до завершения.',
    'auth/popup-blocked': 'Браузер заблокировал всплывающее окно Google. Разрешите всплывающие окна для этого сайта и попробуйте снова.',
    'auth/cancelled-popup-request': 'Предыдущее окно входа через Google было отменено. Попробуйте нажать кнопку ещё раз.',
    'auth/account-exists-with-different-credential': 'Аккаунт с этой почтой уже зарегистрирован другим способом (по паролю). Войдите через почту и пароль.',
    'auth/credential-already-in-use': 'Этот аккаунт Google уже привязан к другому профилю.',
    'auth/operation-not-allowed': 'Вход через Google временно отключён в настройках Firebase.',
    'auth/unauthorized-domain': 'Этот домен не разрешён в настройках входа Firebase.',
    'auth/operation-not-supported-in-this-environment': 'Вход через всплывающее окно не поддерживается в этом браузере. Откройте сайт по обычному адресу HTTPS.',
    'auth/web-storage-unsupported': 'В браузере отключены файлы cookie или локальное хранилище — включите их для входа.',
    'auth/network-request-failed': 'Нет соединения с сервером. Проверьте интернет или отключите блокировщик/VPN.',
    'auth/too-many-requests': 'Слишком много попыток входа. Подождите пару минут и попробуйте снова.',
    'auth/user-disabled': 'Этот аккаунт был отключён администратором.',
    'auth/requires-recent-login': 'Для безопасности нужно заново войти в аккаунт.',
    'auth/internal-error': 'Внутренняя ошибка сервиса входа Google. Попробуйте ещё раз через несколько секунд.',
    'auth/timeout': 'Время ожидания ответа от сервера истекло. Попробуйте ещё раз.',
    'auth/invalid-api-key': 'Неверный ключ конфигурации Firebase.',
    'auth/quota-exceeded': 'Превышен дневной лимит запросов сервиса авторизации.',
    'permission-denied': 'Нет прав доступа к облачным данным. Попробуйте перезайти в аккаунт.',
    'unavailable': 'Облачная база временно недоступна. Данные сохранены локально.',
    'resource-exhausted': 'Достигнут лимит облачного хранилища.',
  };
  if (map[code]) return map[code];
  // Никогда не показываем сырые английские сообщения Firebase
  const msg = String(err?.message || '');
  if (/popup/i.test(msg)) return 'Не удалось открыть окно входа через Google. Разрешите всплывающие окна и попробуйте снова.';
  if (/network|fetch|offline/i.test(msg)) return 'Нет соединения с сервером. Проверьте подключение к интернету.';
  return 'Не удалось выполнить вход. Попробуйте ещё раз.';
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
  let db;
  try {
    // Автоматический fallback на long-polling спасает от «Ошибки облака» при VPN/антивирусах/прокси
    db = fsMod.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    db = fsMod.getFirestore(app);
  }
  fb = { app, auth, db, authMod, fsMod };
  return fb;
}

function sanitizeForFirestore(val) {
  return JSON.parse(JSON.stringify(val ?? {}));
}

function buildSafeCloudPayload() {
  const items = sanitizeForFirestore(userList);
  const profile = sanitizeForFirestore(userProfile);
  let payload = { items, profile, updatedAt: Date.now() };
  // Защита от лимита документа Firestore (1 МБ): если баннер/аватар переполняют документ — убираем тяжёлую картинку из облака
  if (JSON.stringify(payload).length > 860000 && profile.banner) {
    profile.banner = '';
    payload = { items, profile, updatedAt: Date.now() };
  }
  if (JSON.stringify(payload).length > 860000 && profile.avatar && profile.avatar.startsWith('data:')) {
    profile.avatar = '';
    payload = { items, profile, updatedAt: Date.now() };
  }
  return payload;
}

async function pullAndMergeCloud(uid, attempt = 0) {
  if (!fb || !uid) return;
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    const snap = await fb.fsMod.getDoc(ref);
    if (!currentUser || currentUser.uid !== uid) return;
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
    if (!currentUser || currentUser.uid !== uid) return;
    console.warn('[AniNovinki Cloud pull]', err?.code, err?.message);
    if (attempt < 1) {
      await new Promise(r => setTimeout(r, 1400));
      if (currentUser && currentUser.uid === uid) return pullAndMergeCloud(uid, attempt + 1);
      return;
    }
    notifyStatus({ configured: true, user: currentUser, sync: 'error', error: translateAuthError(err) });
  }
}

async function pushCloudNow(uid, attempt = 0) {
  if (!fb || !uid) return;
  if (!currentUser || currentUser.uid !== uid) return;
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    const payload = buildSafeCloudPayload();
    await fb.fsMod.setDoc(ref, payload);
    if (!currentUser || currentUser.uid !== uid) return;
    notifyStatus({ configured: true, user: currentUser, sync: 'synced' });
  } catch (err) {
    if (!currentUser || currentUser.uid !== uid) return;
    console.warn('[AniNovinki Cloud push]', err?.code, err?.message);
    if (attempt < 1) {
      await new Promise(r => setTimeout(r, 1400));
      if (currentUser && currentUser.uid === uid) return pushCloudNow(uid, attempt + 1);
      return;
    }
    notifyStatus({ configured: true, user: currentUser, sync: 'error', error: translateAuthError(err) });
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
  clearTimeout(saveTimer);
  currentUser = null;
  notifyStatus({ configured: isFirebaseConfigured(), user: null, sync: 'idle' });
  if (!fb) return;
  await fb.authMod.signOut(fb.auth);
  currentUser = null;
  notifyStatus({ configured: isFirebaseConfigured(), user: null, sync: 'idle' });
}

export async function forceSyncNow() {
  if (currentUser) await pullAndMergeCloud(currentUser.uid);
}

export async function submitFeedbackMessage({ topic = 'Идея', contact = '', text = '' }) {
  const cleanText = String(text || '').trim().slice(0, 1200);
  if (cleanText.length < 3) throw new Error('Напишите хотя бы несколько слов.');
  if (!isFirebaseConfigured()) {
    const err = new Error('Форма временно недоступна.');
    err.code = 'not-configured';
    throw err;
  }
  const { db, fsMod } = await loadFirebase();
  try {
    await fsMod.addDoc(fsMod.collection(db, 'feedback'), {
      topic: String(topic || 'Другое').slice(0, 60),
      contact: String(contact || '').trim().slice(0, 100),
      text: cleanText,
      uid: currentUser?.uid || null,
      createdAt: Date.now(),
    });
  } catch (err) {
    const wrapped = new Error(
      err?.code === 'permission-denied'
        ? 'Приём сообщений в базе ещё не включён правилами Firestore.'
        : translateAuthError(err)
    );
    wrapped.code = err?.code || 'unknown';
    throw wrapped;
  }
}
