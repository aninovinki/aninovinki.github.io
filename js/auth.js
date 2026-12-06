import { FIREBASE_CONFIG, isFirebaseConfigured } from './firebase-config.js?v=116';
import {
  userList, mergeRemoteList, onListChange,
  userNotes, mergeRemoteNotes,
  userProfile, mergeRemoteProfile, onProfileChange,
  resetLocalAccountData, getCloudExtras, mergeRemoteExtras,
  clearAllNotifs, clearRandomHistory, clearCropMeta,
} from './storage.js?v=116';

const FB_VER = '11.0.2';
const FB_BASE = `https://www.gstatic.com/firebasejs/${FB_VER}`;

let fb = null;
let currentUser = null;
let saveTimer = null;
let statusListener = null;
let listUpdatedListener = null;
let deletingAccountUid = null;
const activeCloudWrites = new Set();
const cloudStateByUid = new Map();
const activeCloudReads = new Map();
const deferredCloudWrites = new Set();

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
  const notes = sanitizeForFirestore(userNotes);
  const profile = sanitizeForFirestore(userProfile);
  const extras = sanitizeForFirestore(getCloudExtras());
  const email = currentUser?.email || '';
  let payload = { items, notes, profile, ...extras, email, updatedAt: Date.now() };
  // Защита от лимита документа Firestore (1 МБ): если баннер/аватар переполняют документ — убираем тяжёлую картинку из облака
  if (JSON.stringify(payload).length > 860000 && profile.banner) {
    profile.banner = '';
    payload = { items, notes, profile, ...extras, email, updatedAt: Date.now() };
  }
  if (JSON.stringify(payload).length > 860000 && profile.avatar && profile.avatar.startsWith('data:')) {
    profile.avatar = '';
    payload = { items, notes, profile, ...extras, email, updatedAt: Date.now() };
  }
  return payload;
}

const LAST_UID_KEY = 'aninovinki_last_uid_v1';

function collectionChanges(before, after) {
  return [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
    .filter(key => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]));
}

function overlayChangedEntries(remote, before, after) {
  const merged = { ...remote };
  for (const key of collectionChanges(before, after)) {
    if (Object.hasOwn(after || {}, key)) Object.defineProperty(merged, key, { value: after[key], enumerable: true, writable: true, configurable: true });
    else delete merged[key];
  }
  return merged;
}

function mergeCloudData(data) {
  resetLocalAccountData();
  mergeRemoteList(data.items);
  mergeRemoteNotes(data.notes);
  mergeRemoteProfile(data.profile);
  mergeRemoteExtras(data);
}

function accountSnapshot() {
  return sanitizeForFirestore({ items: userList, notes: userNotes, profile: userProfile, ...getCloudExtras() });
}

async function pullAndMergeCloud(uid) {
  if (!fb || !uid || deletingAccountUid === uid) return;
  if (activeCloudReads.has(uid)) return activeCloudReads.get(uid);
  const operation = Promise.resolve().then(() => readCloudData(uid));
  activeCloudReads.set(uid, operation);
  try { await operation; }
  finally {
    activeCloudReads.delete(uid);
    if (deferredCloudWrites.delete(uid) && currentUser?.uid === uid && cloudStateByUid.has(uid)) scheduleCloudPush();
  }
}

async function readCloudData(uid) {
  if (currentUser?.uid !== uid || deletingAccountUid === uid) return;
  let previousUid;
  // Если вошли под другим аккаунтом — очищаем локальные данные предыдущего, чтобы они не перенеслись
  try {
    previousUid = localStorage.getItem(LAST_UID_KEY);
    if (previousUid && previousUid !== uid) {
      resetLocalAccountData();
    }
    localStorage.setItem(LAST_UID_KEY, uid);
  } catch {}
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    deferredCloudWrites.add(uid);
  }
  const beforeRead = cloudStateByUid.get(uid)?.snapshot || (previousUid ? accountSnapshot() : {});
  await Promise.allSettled(activeCloudWrites);
  if (currentUser?.uid !== uid || deletingAccountUid === uid) return;
  await readCloudDataAttempt(uid, beforeRead);
}

async function readCloudDataAttempt(uid, beforeRead, attempt = 0) {
  if (currentUser?.uid !== uid || deletingAccountUid === uid) return;
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    const snap = await fb.fsMod.getDoc(ref);
    if (!currentUser || currentUser.uid !== uid || deletingAccountUid === uid) return;
    if (snap.exists()) {
      const data = snap.data();
      const local = accountSnapshot();
      mergeCloudData(data);
      const cloudSnapshot = accountSnapshot();
      cloudStateByUid.set(uid, { exists: true, snapshot: cloudSnapshot });
      const merged = { ...cloudSnapshot };
      let changed = false;
      for (const field of ['items', 'notes', 'dates']) {
        if (!collectionChanges(beforeRead[field], local[field]).length) continue;
        changed = true;
        merged[field] = overlayChangedEntries(cloudSnapshot[field], beforeRead[field], local[field]);
      }
      for (const field of ['profile', 'tierList', 'customLists', 'wheelItems', 'wheelHistory', 'episodeReviews']) {
        if (!beforeRead[field] || JSON.stringify(beforeRead[field]) === JSON.stringify(local[field])) continue;
        merged[field] = local[field];
        changed = true;
      }
      if (changed) {
        mergeCloudData(merged);
        deferredCloudWrites.add(uid);
      }
      notifyStatus({ configured: true, user: currentUser, sync: 'synced' });
      if (listUpdatedListener) listUpdatedListener();
    } else {
      cloudStateByUid.set(uid, { exists: false, snapshot: {} });
      deferredCloudWrites.add(uid);
    }
  } catch (err) {
    if (!currentUser || currentUser.uid !== uid) return;
    console.warn('[AniNovinki Cloud pull]', err?.code, err?.message);
    if (attempt < 1) {
      await new Promise(r => setTimeout(r, 1400));
      if (currentUser?.uid === uid) return readCloudDataAttempt(uid, beforeRead, attempt + 1);
      return;
    }
    notifyStatus({ configured: true, user: currentUser, sync: 'error', error: translateAuthError(err) });
  }
}

async function pushCloudNow(uid, attempt = 0) {
  if (!fb || !uid) return;
  if (!currentUser || currentUser.uid !== uid || deletingAccountUid === uid) return;
  if (activeCloudReads.has(uid)) { deferredCloudWrites.add(uid); return; }
  if (!cloudStateByUid.has(uid)) { deferredCloudWrites.add(uid); await pullAndMergeCloud(uid); return; }
  while (activeCloudWrites.size) await Promise.allSettled(activeCloudWrites);
  if (currentUser?.uid !== uid || deletingAccountUid === uid) return;
  if (activeCloudReads.has(uid)) { deferredCloudWrites.add(uid); return; }
  notifyStatus({ configured: true, user: currentUser, sync: 'syncing' });
  try {
    const ref = fb.fsMod.doc(fb.db, 'users', uid);
    const payload = buildSafeCloudPayload();
    const before = cloudStateByUid.get(uid);
    const snapshot = accountSnapshot();
    let write;
    if (before.exists) {
      const fields = [];
      for (const collection of ['items', 'notes', 'dates']) {
        for (const key of collectionChanges(before.snapshot[collection], snapshot[collection])) {
          const value = Object.hasOwn(payload[collection], key) ? payload[collection][key] : fb.fsMod.deleteField();
          fields.push(new fb.fsMod.FieldPath(collection, key), value);
        }
      }
      for (const field of ['profile', 'tierList', 'customLists', 'wheelItems', 'wheelHistory', 'episodeReviews']) {
        if (JSON.stringify(before.snapshot[field]) !== JSON.stringify(snapshot[field])) fields.push(field, payload[field]);
      }
      if (!fields.length) {
        notifyStatus({ configured: true, user: currentUser, sync: 'synced' });
        return;
      }
      write = fb.fsMod.updateDoc(ref, ...fields, 'email', payload.email, 'updatedAt', payload.updatedAt);
    } else {
      write = fb.fsMod.setDoc(ref, payload);
    }
    activeCloudWrites.add(write);
    try {
      await write;
      if (currentUser?.uid === uid && deletingAccountUid !== uid) cloudStateByUid.set(uid, { exists: true, snapshot });
    } finally { activeCloudWrites.delete(write); }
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
  if (!currentUser || !fb || deletingAccountUid === currentUser.uid) return;
  const uid = currentUser.uid;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    pushCloudNow(uid);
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
        emailVerified: user.emailVerified === true,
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
  if (currentUser) cloudStateByUid.delete(currentUser.uid);
  currentUser = null;
  resetLocalAccountData();
  try { localStorage.removeItem(LAST_UID_KEY); } catch {}
  if (listUpdatedListener) listUpdatedListener();
  notifyStatus({ configured: isFirebaseConfigured(), user: null, sync: 'idle' });
  if (!fb) return;
  await fb.authMod.signOut(fb.auth);
  currentUser = null;
  notifyStatus({ configured: isFirebaseConfigured(), user: null, sync: 'idle' });
}

export async function forceSyncNow() {
  if (currentUser) await pullAndMergeCloud(currentUser.uid);
}

export function getAccountDeleteProviders() {
  return fb?.auth.currentUser?.providerData.map(provider => provider.providerId) || [];
}

export async function verifyAccountForDeletion(uid, provider, password) {
  const { auth, authMod } = await loadFirebase();
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Войдите в нужный аккаунт и начните удаление заново.');
  try {
    if (provider === 'password' && user.email) {
      await authMod.reauthenticateWithCredential(user, authMod.EmailAuthProvider.credential(user.email, password));
    } else if (provider === 'google.com') {
      await authMod.reauthenticateWithPopup(user, new authMod.GoogleAuthProvider());
    } else {
      throw new Error('Способ входа для этого аккаунта не поддерживается.');
    }
  } catch (err) {
    throw new Error(err?.code === 'auth/user-mismatch' ? 'Выберите тот же аккаунт Google, в который уже вошли.' : err?.code ? translateAuthError(err) : err.message);
  }
}

export async function deleteOwnAccount(uid) {
  const { auth, authMod, db, fsMod } = await loadFirebase();
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Аккаунт сменился. Начните удаление заново.');
  const token = await user.getIdTokenResult();
  const authTime = Date.parse(token.authTime);
  if (!Number.isFinite(authTime) || Date.now() - authTime >= 4 * 60_000) {
    throw new Error('Подтверждение входа истекло. Вернитесь на предыдущий этап и подтвердите вход снова.', { cause: 'reauth' });
  }
  if (auth.currentUser?.uid !== uid) throw new Error('Аккаунт сменился. Начните удаление заново.');

  deletingAccountUid = uid;
  clearTimeout(saveTimer);
  await Promise.allSettled(activeCloudWrites);
  let profileDeleted = false;
  try {
    await fsMod.deleteDoc(fsMod.doc(db, 'users', uid));
    profileDeleted = true;
    await authMod.deleteUser(user);
  } catch (err) {
    if (!profileDeleted) deletingAccountUid = null;
    const message = profileDeleted
      ? 'Данные в облаке удалены, но Firebase не подтвердил удаление входа. Повторите последний этап.'
      : 'Не удалось удалить данные аккаунта. Проверьте соединение и повторите попытку.';
    throw new Error(message, { cause: err?.code === 'auth/requires-recent-login' ? 'reauth' : undefined });
  }

  deletingAccountUid = null;
  resetLocalAccountData();
  try {
    for (const key of [LAST_UID_KEY, 'aninovinki_session_hint', 'aninovinki_notifs_v1', 'aninovinki_shiki_nick_v1']) {
      localStorage.removeItem(key);
    }
  } catch {}
  clearAllNotifs();
  clearRandomHistory();
  await Promise.allSettled([clearCropMeta('avatar'), clearCropMeta('banner')]);
  if (listUpdatedListener) listUpdatedListener();
}

export async function submitFeedbackMessage({ topic = 'Идея', contact = '', text = '' }) {
  const cleanText = String(text || '').trim().slice(0, 1200);
  if (cleanText.length < 3) throw new Error('Напишите хотя бы несколько слов.');
  if (!isFirebaseConfigured()) {
    const err = new Error('Форма временно недоступна.');
    err.code = 'not-configured';
    throw err;
  }
  const { auth, db, fsMod } = await loadFirebase();
  await auth.authStateReady();
  const author = auth.currentUser;
  const view = new URLSearchParams(location.hash.slice(1)).get('view');
  try {
    await fsMod.addDoc(fsMod.collection(db, 'feedback'), {
      topic: ['Идея', 'Ошибка', 'Вопрос', 'Другое'].includes(topic) ? topic : 'Другое',
      contact: String(contact || '').trim().slice(0, 100),
      text: cleanText,
      status: 'new',
      uid: author?.uid || null,
      authorName: (author?.displayName || '').slice(0, 100),
      authorEmail: author?.email || '',
      page: /^[a-z0-9_-]{1,32}$/.test(view || '') ? `#view=${view}` : '',
      createdAt: fsMod.serverTimestamp(),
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

// Проверка прав администратора по SHA-256 хешу почты (личная почта не хранится в открытом коде)
const ADMIN_EMAIL_HASH = '7e9e22272ed8c61e80f2211f21cb44becf943938ad5b50763d49bb2753ecb763';

async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

export async function isAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  if (!email || !user.emailVerified || !globalThis.crypto?.subtle) return false;
  try {
    return (await sha256Hex(email)) === ADMIN_EMAIL_HASH;
  } catch {
    return false;
  }
}

export async function fetchAdminFeedback() {
  const { db, fsMod } = await loadFirebase();
  const snap = await fsMod.getDocs(fsMod.collection(db, 'feedback'));
  const rows = [];
  snap.forEach(d => {
    const v = d.data() || {};
    rows.push({
      id: d.id,
      topic: v.topic || 'Другое',
      contact: v.contact || '',
      text: v.text || '',
      status: v.status === 'read' ? 'read' : 'new',
      uid: v.uid || null,
      authorName: v.authorName || '',
      authorEmail: v.authorEmail || '',
      page: v.page || '',
      createdAt: typeof v.createdAt?.toMillis === 'function' ? v.createdAt.toMillis() : Number(v.createdAt) || 0,
    });
  });
  rows.sort((a, b) => b.createdAt - a.createdAt);
  return rows;
}

export async function updateAdminFeedbackStatus(id, status) {
  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'feedback', id);
  await fsMod.updateDoc(ref, { status: status === 'read' ? 'read' : 'new' });
}

export async function deleteAdminFeedback(id) {
  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'feedback', id);
  await fsMod.deleteDoc(ref);
}

export async function fetchAdminUsers() {
  const { db, fsMod } = await loadFirebase();
  const snap = await fsMod.getDocs(fsMod.collection(db, 'users'));
  const rows = [];
  snap.forEach(d => {
    const v = d.data() || {};
    const itemsObj = v.items && typeof v.items === 'object' ? v.items : {};
    const entries = Object.values(itemsObj);
    let favorites = 0;
    let completed = 0;
    for (const e of entries) {
      if (e?.favorite) favorites++;
      if (e?.listStatus === 'completed') completed++;
    }
    const p = v.profile && typeof v.profile === 'object' ? v.profile : {};
    rows.push({
      uid: d.id,
      email: typeof v.email === 'string' ? v.email : '',
      nickname: typeof p.nickname === 'string' && p.nickname ? p.nickname : 'Без ника',
      bio: p.bio || '',
      avatar: p.avatar || '',
      totalItems: entries.length,
      favorites,
      completed,
      updatedAt: Number(v.updatedAt) || 0,
    });
  });
  rows.sort((a, b) => b.updatedAt - a.updatedAt);
  return rows;
}
