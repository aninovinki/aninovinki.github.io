import { LIST_STATUS_MAP, isReadMedia } from './constants.js?v=117';
import { parseLibTitleUrl, safeImageUrl, isSaekanoPilot, progressCount, progressLimit } from './utils.js?v=117';

const LIB_GENERIC_FORMATS = new Set(['AnimeLib', 'MangaLib', 'RanobeLib', '']);

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isSafeKey = k => typeof k === 'string' && k.length > 0 && !BAD_KEYS.has(k);

const LIST_KEY = 'aninovinki_mylist_v2';
const NOTES_KEY = 'aninovinki_notes_v1';
const DATES_KEY = 'aninovinki_dates_v1';
const NOTIF_KEY = 'aninovinki_notifs_v1';
const PROFILE_KEY = 'aninovinki_profile_v1';
const LEGACY_FAV_KEY = 'aninovinki_favs_v1';
const THEME_KEY = 'aninovinki_theme_v1';
const SRC_KEY = 'aninovinki_source_v1';
const EP_REVIEWS_KEY = 'aninovinki_ep_reviews_v1';

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function finiteNumber(value, fallback = 0) {
  if (typeof value !== 'number' && typeof value !== 'string') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

// Нормализация старых ключей shiki:123 -> mal:123 для единого списка между Shikimori и AniList
function normalizeEntry(k, raw) {
  if (!raw || typeof raw !== 'object') return null;
  let key = typeof raw.key === 'string' && raw.key ? raw.key : k;
  const mediaType = raw.mediaType || (key.startsWith('manga:') || key.startsWith('al-manga:') ? 'manga' : 'anime');
  let shikiId = raw.shikiId || (raw.source === 'shiki' ? String(raw.id) : null);
  let alId = raw.alId || (raw.source === 'anilist' ? String(raw.id) : null);
  let malId = raw.malId || shikiId || null;

  if (mediaType === 'anime') {
    if (key.startsWith('shiki:')) {
      malId = key.slice(6);
      shikiId = malId;
      key = `mal:${malId}`;
    } else if (malId && raw.source !== 'lib' && !key.startsWith('mal:')) {
      key = `mal:${malId}`;
    }
  }

  const titleRu = raw.titleRu || (raw.source === 'shiki' ? raw.title : '');
  const titleEn = raw.titleEn || (raw.source === 'anilist' ? raw.title : (raw.origTitle || raw.title || ''));
  const pilot = isSaekanoPilot({ key });
  const episodes = pilot ? 1 : progressCount(raw.episodes);
  const watchedEp = progressCount(raw.watchedEp);

  return {
    ...raw,
    key,
    mediaType,
    malId: malId ? String(malId) : null,
    shikiId: shikiId ? String(shikiId) : null,
    alId: alId ? String(alId) : null,
    titleRu: titleRu || '',
    titleEn: titleEn || '',
    score: finiteNumber(raw.score, null),
    status: pilot ? 'released' : raw.status,
    episodes,
    episodesAired: pilot ? 1 : progressCount(raw.episodesAired),
    watchedEp: episodes ? Math.min(watchedEp, episodes) : watchedEp,
    userScore: Math.max(0, Math.min(10, finiteNumber(raw.userScore))),
    watchedDate: typeof raw.watchedDate === 'string' ? raw.watchedDate.slice(0, 10) : '',
    userNote: typeof raw.userNote === 'string' ? raw.userNote.slice(0, 1000) : '',
    addedAt: raw.addedAt || raw.updatedAt || raw.savedAt || Date.now(),
  };
}

// Автоматическая миграция старых записей в единый формат (mal:ID)
function loadInitialList() {
  const current = readJSON(LIST_KEY, null);
  if (current && typeof current === 'object') {
    const normalized = {};
    let changed = false;
    for (const [k, raw] of Object.entries(current)) {
      if (!isSafeKey(k)) continue;
      const n = normalizeEntry(k, raw);
      if (!n || !isSafeKey(n.key)) continue;
      if (n.key !== k || !raw.addedAt || raw.titleRu === undefined) changed = true;
      const prev = normalized[n.key];
      normalized[n.key] = prev && (prev.updatedAt || 0) > (n.updatedAt || 0) ? prev : n;
    }
    if (changed) writeJSON(LIST_KEY, normalized);
    return normalized;
  }

  const legacy = readJSON(LEGACY_FAV_KEY, null);
  if (legacy && typeof legacy === 'object') {
    const migrated = {};
    for (const [k, v] of Object.entries(legacy)) {
      const ts = v.savedAt || Date.now();
      const n = normalizeEntry(k, {
        ...v,
        listStatus: 'planned',
        watchedEp: 0,
        userScore: 0,
        addedAt: ts,
        updatedAt: ts,
      });
      if (n) migrated[n.key] = n;
    }
    writeJSON(LIST_KEY, migrated);
    return migrated;
  }
  return {};
}

export const userList = loadInitialList();
export const userNotes = (() => {
  const saved = readJSON(NOTES_KEY, {}) || {};
  const clean = {};
  for (const [k, v] of Object.entries(saved)) {
    if (isSafeKey(k) && typeof v === 'string' && v.trim()) clean[k] = v.slice(0, 1000);
  }
  // Подтягиваем уже существующие заметки из списка
  for (const [k, e] of Object.entries(userList)) {
    if (e?.userNote && !clean[k]) clean[k] = String(e.userNote).slice(0, 1000);
  }
  return clean;
})();

export function getUserNote(key) {
  if (!isSafeKey(key)) return '';
  return userNotes[key] || userList[key]?.userNote || '';
}

export function setUserNote(key, text, triggerCloud = true) {
  if (!isSafeKey(key)) return;
  const clean = String(text || '').slice(0, 1000);
  if (clean.trim()) userNotes[key] = clean;
  else delete userNotes[key];
  writeJSON(NOTES_KEY, userNotes);
  if (userList[key]) {
    userList[key].userNote = clean;
    userList[key].updatedAt = Date.now();
    writeJSON(LIST_KEY, userList);
  }
  if (triggerCloud && onListChangeCb) onListChangeCb();
}

export const userDates = (() => {
  const saved = readJSON(DATES_KEY, {}) || {};
  const clean = {};
  for (const [k, v] of Object.entries(saved)) {
    if (isSafeKey(k) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) clean[k] = v;
  }
  for (const [k, e] of Object.entries(userList)) {
    if (e?.watchedDate && !clean[k]) clean[k] = String(e.watchedDate).slice(0, 10);
  }
  return clean;
})();

export function getUserDate(key) {
  if (!isSafeKey(key)) return '';
  return userDates[key] || userList[key]?.watchedDate || '';
}

export function setUserDate(key, dateStr, triggerCloud = true) {
  if (!isSafeKey(key)) return;
  const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) : '';
  if (clean) userDates[key] = clean;
  else delete userDates[key];
  writeJSON(DATES_KEY, userDates);
  if (userList[key]) {
    userList[key].watchedDate = clean;
    userList[key].updatedAt = Date.now();
    writeJSON(LIST_KEY, userList);
  }
  if (triggerCloud && onListChangeCb) onListChangeCb();
}

export function mergeRemoteNotes(remote) {
  if (!remote || typeof remote !== 'object') return;
  for (const [k, v] of Object.entries(remote)) {
    if (isSafeKey(k) && typeof v === 'string' && v.trim() && !userNotes[k]) {
      userNotes[k] = v.slice(0, 1000);
    }
  }
  writeJSON(NOTES_KEY, userNotes);
}

let onListChangeCb = null;
export function onListChange(cb) {
  onListChangeCb = cb;
}

export function persistList(triggerCloud = true) {
  writeJSON(LIST_KEY, userList);
  if (triggerCloud && onListChangeCb) onListChangeCb(userList);
}

export function replaceAllListEntries(remoteItems) {
  if (!remoteItems || typeof remoteItems !== 'object') return;
  for (const k of Object.keys(userList)) delete userList[k];
  for (const [k, v] of Object.entries(remoteItems)) {
    if (!isSafeKey(k)) continue;
    if (v && v.id && v.title) {
      userList[k] = {
        ...v,
        addedAt: v.addedAt || v.updatedAt || Date.now(),
      };
    }
  }
  persistList(false);
}

export function mergeRemoteList(remoteItems) {
  if (!remoteItems || typeof remoteItems !== 'object') return;
  for (const [k, raw] of Object.entries(remoteItems)) {
    if (!isSafeKey(k)) continue;
    const v = normalizeEntry(k, raw);
    if (!v || !isSafeKey(v.key) || !v.id || !v.title) continue;
    const local = userList[v.key];
    if (!local || (v.updatedAt || 0) > (local.updatedAt || 0)) {
      userList[v.key] = {
        ...v,
        titleRu: v.titleRu || local?.titleRu || '',
        titleEn: v.titleEn || local?.titleEn || '',
        shikiId: v.shikiId || local?.shikiId || null,
        alId: v.alId || local?.alId || null,
        addedAt: local?.addedAt || v.addedAt || v.updatedAt || Date.now(),
      };
    }
  }
  persistList(false);
}

export function getListEntry(key) {
  return userList[key] || null;
}

export function setListEntry(item, patch = {}, save = true) {
  const key = item.key;
  const now = Date.now();
  const { keepEntry = false, remove = false, ...cleanPatch } = patch || {};
  const customCount = getTitleCustomLists(key).length;
  const prev = userList[key] || {
    key: item.key,
    mediaType: item.mediaType || 'anime',
    malId: item.malId || null,
    shikiId: item.shikiId || (item.source === 'shiki' ? String(item.id) : null),
    alId: item.alId || (item.source === 'anilist' ? String(item.id) : null),
    source: item.source,
    id: item.id,
    ...(item.externalUrl ? { externalUrl: item.externalUrl } : {}),
    title: item.title,
    titleRu: item.titleRu || (item.source === 'shiki' ? item.title : ''),
    titleEn: item.titleEn || (item.source === 'anilist' ? item.title : (item.origTitle || item.title || '')),
    origTitle: item.origTitle || '',
    poster: item.poster,
    ...(item.posterLarge ? { posterLarge: item.posterLarge } : {}),
    score: item.score || null,
    format: item.format || '',
    status: item.status || '',
    statusRu: item.statusRu || '',
    episodes: item.episodes || null,
    episodesAired: item.episodesAired || null,
    volumes: item.volumes || null,
    duration: item.duration || null,
    seasonRu: item.seasonRu || '',
    genres: item.genres || [],
    listStatus: keepEntry || (cleanPatch.favorite === true && cleanPatch.listStatus === undefined) ? '' : 'planned',
    favorite: false,
    watchedEp: 0,
    userScore: 0,
    watchedDate: userDates[key] || '',
    userNote: userNotes[key] || '',
    notifyEp: false,
    nextEpisodeAt: item.nextEpisodeAt || null,
    addedAt: now,
  };

  const shouldRemove = remove === true
    || (cleanPatch.listStatus === '' && !keepEntry && cleanPatch.favorite !== true)
    || (cleanPatch.favorite === false && !prev.listStatus && !cleanPatch.listStatus && customCount === 0);
  if (shouldRemove) {
    const store = readTierStore();
    const removed = userList[key] || item;
    const linked = Object.keys(store.savedChars).filter(charKey => characterFromTitle(store.savedChars[charKey], removed));
    for (const board of store.lists) {
      board.poolTitles = board.poolTitles.filter(k => k !== key);
      board.extraTitles = board.extraTitles.filter(t => t.key !== key);
      for (const tier of board.tierDefs.titles) board.titles[tier.id] = board.titles[tier.id].filter(k => k !== key);
      for (const tier of board.tierDefs.characters) board.characters[tier.id] = board.characters[tier.id].filter(k => !linked.includes(k));
      board.poolChars = board.poolChars.filter(k => !linked.includes(k));
    }
    for (const charKey of linked) delete store.savedChars[charKey];
    writeTierStore(store, false);
    const date = getUserDate(key);
    delete userList[key];
    if (date) setUserDate(key, date, false);
    const notifications = getNotifState();
    delete notifications.seenEp[key];
    notifications.items = notifications.items.filter(item => item.key !== key);
    saveNotifState(notifications);
    removeKeyFromCustomLists(key);
    if (save) persistList();
    return null;
  }

  const next = {
    ...prev,
    mediaType: item.mediaType || prev.mediaType || 'anime',
    duration: item.duration || prev.duration || null,
    malId: item.malId || prev.malId || null,
    shikiId: item.shikiId || prev.shikiId || null,
    alId: item.alId || prev.alId || null,
    title: item.title || prev.title,
    titleRu: item.titleRu || prev.titleRu || '',
    titleEn: item.titleEn || prev.titleEn || '',
    origTitle: item.origTitle || prev.origTitle || '',
    format: (item.format && !LIB_GENERIC_FORMATS.has(item.format)) ? item.format : (prev.format || item.format || ''),
    seasonRu: item.seasonRu || prev.seasonRu || '',
    genres: Array.isArray(item.genres) && item.genres.length ? item.genres : (prev.genres || []),
    poster: item.poster || prev.poster,
    ...(item.posterLarge ? { posterLarge: item.posterLarge } : {}),
    ...(item.source === 'lib' && item.externalUrl ? { externalUrl: item.externalUrl } : {}),
    score: item.score ?? prev.score,
    status: item.status || prev.status,
    statusRu: item.statusRu || prev.statusRu,
    episodes: progressCount(item.episodes) || progressCount(prev.episodes),
    episodesAired: progressCount(item.episodesAired) || progressCount(prev.episodesAired),
    volumes: item.volumes ?? prev.volumes,
    nextEpisodeAt: item.nextEpisodeAt ?? prev.nextEpisodeAt ?? null,
    notifyEp: prev.notifyEp !== false,
    ...cleanPatch,
    favorite: cleanPatch.favorite !== undefined ? Boolean(cleanPatch.favorite) : Boolean(prev.favorite),
    addedAt: prev.addedAt || now,
    updatedAt: now,
  };

  if (isSaekanoPilot(item)) Object.assign(next, { episodes: 1, episodesAired: 1, status: 'released' });

  // Если выбрали «Просмотрено» и известно число эпизодов — выставим прогресс
  if (cleanPatch.listStatus === 'completed' && cleanPatch.watchedEp === undefined && next.episodes && progressLimit(next) === next.episodes) {
    next.watchedEp = next.episodes;
  }
  next.watchedEp = progressCount(next.watchedEp);
  if (next.episodes && next.watchedEp > next.episodes) next.watchedEp = next.episodes;

  if (patch.watchedDate !== undefined) {
    const cleanD = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.watchedDate || '')) ? String(patch.watchedDate) : '';
    if (cleanD) userDates[key] = cleanD;
    else delete userDates[key];
    writeJSON(DATES_KEY, userDates);
    next.watchedDate = cleanD;
  } else if (!next.watchedDate && userDates[key]) {
    next.watchedDate = userDates[key];
  }
  userList[key] = next;
  if (save) {
    recordInitialSeenEp(next);
    persistList();
  }
  return next;
}

export function setListProgress(item, value) {
  const entry = getListEntry(item.key);
  if (!entry || !Number.isSafeInteger(value)) return entry;
  const current = entry.watchedEp || 0;
  const limit = progressLimit(entry);
  const watchedEp = Math.max(0, Math.min(value, Math.max(current, limit ?? 0)));
  return watchedEp === current ? entry : setListEntry(item, { watchedEp });
}

// --- Уведомления о выходе новых серий ---
const DEFAULT_NOTIF_STATE = {
  browserEnabled: false,
  seenEp: {},
  items: [],
  lastCheckAt: 0,
};

export function getNotifState() {
  const raw = readJSON(NOTIF_KEY, null);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_NOTIF_STATE, seenEp: {}, items: [] };
  return {
    browserEnabled: Boolean(raw.browserEnabled),
    seenEp: raw.seenEp && typeof raw.seenEp === 'object' ? raw.seenEp : {},
    items: Array.isArray(raw.items) ? raw.items.slice(0, 40) : [],
    lastCheckAt: Number(raw.lastCheckAt) || 0,
  };
}

export function saveNotifState(next) {
  writeJSON(NOTIF_KEY, {
    browserEnabled: Boolean(next.browserEnabled),
    seenEp: next.seenEp && typeof next.seenEp === 'object' ? next.seenEp : {},
    items: Array.isArray(next.items) ? next.items.slice(0, 40) : [],
    lastCheckAt: Number(next.lastCheckAt) || 0,
  });
}

export function recordInitialSeenEp(entry) {
  if (!entry || !isSafeKey(entry.key)) return;
  const st = getNotifState();
  if (st.seenEp[entry.key] === undefined && Number(entry.episodesAired) > 0) {
    st.seenEp[entry.key] = Number(entry.episodesAired) || 0;
    saveNotifState(st);
  }
}

export function getUnreadNotifCount() {
  return getNotifState().items.filter(it => !it.read).length;
}

export function markAllNotifsRead() {
  const st = getNotifState();
  let changed = false;
  for (const it of st.items) {
    if (!it.read) { it.read = true; changed = true; }
  }
  if (changed) saveNotifState(st);
}

export function markNotifRead(id) {
  const st = getNotifState();
  const hit = st.items.find(it => it.id === id);
  if (hit && !hit.read) {
    hit.read = true;
    saveNotifState(st);
  }
}

export function clearAllNotifs() {
  const st = getNotifState();
  st.items = [];
  saveNotifState(st);
}

export function disableAllEntryNotifications() {
  const state = getNotifState();
  const now = Date.now();
  for (const entry of Object.values(userList)) {
    if (entry.notifyEp === false) continue;
    entry.notifyEp = false;
    entry.updatedAt = now;
    delete state.seenEp[entry.key];
  }
  saveNotifState(state);
  persistList();
}

export function toggleEntryNotify(key) {
  const ent = userList[key];
  if (!ent) return false;
  ent.notifyEp = ent.notifyEp === false;
  const state = getNotifState();
  delete state.seenEp[key];
  if (ent.notifyEp && ent.episodesAired > 0) state.seenEp[key] = ent.episodesAired;
  saveNotifState(state);
  ent.updatedAt = Date.now();
  persistList();
  return ent.notifyEp;
}

export function exportListJSON() {
  const payload = {
    app: 'AniNovinki',
    version: 2,
    exportedAt: new Date().toISOString(),
    items: userList,
    customLists: getCustomLists(),
    episodeReviews: getAllEpisodeReviews(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `aninovinki-spiski-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importListFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const items = parsed?.items && typeof parsed.items === 'object' ? parsed.items : parsed;
  if (!items || typeof items !== 'object' || Array.isArray(items)) {
    throw new Error('Неверный формат JSON-файла.');
  }
  const imported = Object.create(null);
  for (const [k, raw] of Object.entries(items)) {
    if (!isSafeKey(k)) continue;
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.title) continue;
    const status = raw.listStatus === ''
      ? ''
      : (typeof raw.listStatus === 'string' && Object.hasOwn(LIST_STATUS_MAP, raw.listStatus) ? raw.listStatus : 'planned');
    const key = raw.key || k;
    if (!isSafeKey(key)) continue;
    const lib = raw.source === 'lib' ? parseLibTitleUrl(raw.externalUrl, raw.title) : null;
    if (raw.source === 'lib' && !lib) continue;
    const fields = {};
    for (const field of ['titleRu', 'titleEn', 'origTitle', 'format', 'status', 'statusRu', 'seasonRu', 'nextEpisodeAt', 'userNote', 'watchedDate', 'malId', 'alId', 'shikiId']) {
      if (typeof raw[field] === 'string' || typeof raw[field] === 'number') fields[field] = String(raw[field]);
    }
    const entry = normalizeEntry(key, {
      ...fields,
      key,
      id: String(raw.id),
      source: ['anilist', 'kitsu', 'manual', 'lib'].includes(raw.source) ? raw.source : 'shiki',
      mediaType: typeof raw.mediaType === 'string' ? raw.mediaType : undefined,
      title: String(raw.title),
      ...(lib ? { externalUrl: lib.externalUrl } : {}),
      poster: safeImageUrl(raw.poster),
      posterLarge: safeImageUrl(raw.posterLarge),
      genres: Array.isArray(raw.genres) ? raw.genres.filter(g => g && typeof g.ru === 'string').map(g => ({ id: String(g.id || ''), ru: g.ru })) : [],
      score: raw.score,
      episodes: raw.episodes,
      episodesAired: raw.episodesAired,
      volumes: progressCount(raw.volumes),
      duration: progressCount(raw.duration),
      listStatus: status,
      watchedEp: raw.watchedEp,
      userScore: raw.userScore,
      favorite: raw.favorite === true,
      notifyEp: raw.notifyEp !== false,
      addedAt: finiteNumber(raw.addedAt) || finiteNumber(raw.updatedAt) || Date.now(),
      updatedAt: Date.now(),
    });
    imported[entry.key] = entry;
  }
  const entries = Object.values(imported);
  if (!entries.length && !(parsed?.app === 'AniNovinki' && Object.keys(items).length === 0)) {
    throw new Error('В файле не найдено списков АниНовинок.');
  }
  const missing = entries.filter(entry => !Object.hasOwn(userList, entry.key));
  if (missing.length) {
    const merged = { ...userList };
    for (const entry of missing) merged[entry.key] = entry;
    // Проверяем, что копия помещается в хранилище, до изменения открытого списка.
    try { localStorage.setItem(LIST_KEY, JSON.stringify(merged)); }
    catch { throw new Error('Не удалось сохранить список в браузере. Проверьте свободное место.'); }
    for (const entry of missing) {
      userList[entry.key] = entry;
      if (entry.userNote) userNotes[entry.key] = entry.userNote;
      if (entry.watchedDate) userDates[entry.key] = entry.watchedDate;
    }
    writeJSON(NOTES_KEY, userNotes);
    writeJSON(DATES_KEY, userDates);
    if (Array.isArray(parsed?.customLists)) {
      mergeImportedCustomLists(parsed.customLists);
    }
    if (parsed?.episodeReviews && typeof parsed.episodeReviews === 'object') {
      mergeImportedEpisodeReviews(parsed.episodeReviews);
    }
    if (onListChangeCb) onListChangeCb(userList);
  } else if (Array.isArray(parsed?.customLists) && parsed.customLists.length) {
    let extrasChanged = mergeImportedCustomLists(parsed.customLists);
    if (parsed?.episodeReviews && typeof parsed.episodeReviews === 'object') {
      if (mergeImportedEpisodeReviews(parsed.episodeReviews)) extrasChanged = true;
    }
    if (extrasChanged && onListChangeCb) onListChangeCb(userList);
  } else if (parsed?.episodeReviews && typeof parsed.episodeReviews === 'object') {
    if (mergeImportedEpisodeReviews(parsed.episodeReviews) && onListChangeCb) onListChangeCb(userList);
  }
  return { added: missing.length, existing: entries.length - missing.length };
}

export function getSavedTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch { return 'dark'; }
}
export function saveTheme(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
}

export function getSavedSource() {
  try {
    const s = localStorage.getItem(SRC_KEY);
    return (s === 'anilist' || s === 'kitsu') ? s : 'shiki';
  } catch {
    return 'shiki';
  }
}
export function saveSource(src) {
  try { localStorage.setItem(SRC_KEY, src); } catch {}
}

// --- Персонализация профиля (ник, фото-аватар, акцентный цвет, био) ---
const DEFAULT_PROFILE = {
  nickname: '',
  bio: '',
  avatar: '',
  avatarPosX: 50,
  avatarPosY: 50,
  avatarZoom: 1,
  avatarRect: null,
  banner: '',
  bannerPos: 50,
  showBanner: true,
  showStats: true,
  showGenres: true,
  showRecent: true,
  accent: 'indigo',
  density: 'normal',
  cardSize: 'md',
  profileCardSize: 'medium',
  updatedAt: 0,
};

function readProfileFields(value) {
  const fields = {};
  for (const key of Object.keys(DEFAULT_PROFILE)) {
    if (value && Object.hasOwn(value, key)) fields[key] = value[key];
  }
  for (const key of ['avatar', 'banner']) {
    if (Object.hasOwn(fields, key)) fields[key] = safeImageUrl(fields[key]);
  }
  return fields;
}

export const userProfile = {
  ...DEFAULT_PROFILE,
  ...readProfileFields(readJSON(PROFILE_KEY, {})),
};

let onProfileChangeCb = null;
export function onProfileChange(cb) {
  onProfileChangeCb = cb;
}

export function setProfilePatch(patch, triggerCloud = true) {
  Object.assign(userProfile, readProfileFields(patch), { updatedAt: Date.now() });
  writeJSON(PROFILE_KEY, userProfile);
  if (triggerCloud && onProfileChangeCb) onProfileChangeCb(userProfile);
  return userProfile;
}

export function mergeRemoteProfile(remote) {
  if (!remote || typeof remote !== 'object') return false;
  if ((remote.updatedAt || 0) > (userProfile.updatedAt || 0)) {
    Object.assign(userProfile, DEFAULT_PROFILE, readProfileFields(remote));
    writeJSON(PROFILE_KEY, userProfile);
    return true;
  }
  return false;
}

export function resetLocalAccountData() {
  for (const k of Object.keys(userList)) delete userList[k];
  writeJSON(LIST_KEY, {});
  for (const k of Object.keys(userNotes)) delete userNotes[k];
  writeJSON(NOTES_KEY, {});
  for (const k of Object.keys(userDates)) delete userDates[k];
  writeJSON(DATES_KEY, {});
  writeJSON(TIERLIST_KEY, null);
  writeJSON(CUSTOM_LISTS_KEY, []);
  writeJSON(WHEEL_KEY, []);
  writeJSON(WHEEL_HIST_KEY, []);
  for (const k of Object.keys(epReviewsStore)) delete epReviewsStore[k];
  writeJSON(EP_REVIEWS_KEY, {});
  Object.assign(userProfile, {
    nickname: '',
    bio: '',
    avatar: '',
    banner: '',
    bannerPos: 50,
    avatarPosX: 50,
    avatarPosY: 50,
    avatarZoom: 1,
    avatarRect: null,
    accent: 'indigo',
    density: 'grid',
    cardSize: 'md',
    profileCardSize: 'medium',
    showBanner: true,
    showStats: true,
    showGenres: true,
    showRecent: true,
    updatedAt: 0,
  });
  writeJSON(PROFILE_KEY, userProfile);
}

// Надёжное локальное хранилище исходников фото и параметров кадрирования (IndexedDB + память),
// чтобы «Выбрать область» всегда открывало полное исходное фото и позволяло вернуть 100% масштаб!
const CROP_SRC_KEY = 'aninovinki_crop_src_v1';
const CROP_DB_NAME = 'aninovinki_media_v1';
const CROP_STORE = 'crop_sources';
const cropMemCache = {};

function openCropDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IDB'));
    const req = indexedDB.open(CROP_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(CROP_STORE)) {
        req.result.createObjectStore(CROP_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCropMeta(type) {
  if (cropMemCache[type]) return cropMemCache[type];
  try {
    const db = await openCropDB();
    const val = await new Promise((resolve, reject) => {
      const tx = db.transaction(CROP_STORE, 'readonly');
      const req = tx.objectStore(CROP_STORE).get(type);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (val && val.src) {
      cropMemCache[type] = val;
      return val;
    }
  } catch {}
  const legacy = readJSON(CROP_SRC_KEY, {}) || {};
  if (legacy[type]) {
    const meta = typeof legacy[type] === 'string'
      ? { src: legacy[type], zoom: 1, normX: 0, normY: 0 }
      : legacy[type];
    cropMemCache[type] = meta;
    return meta;
  }
  return null;
}

export async function saveCropMeta(type, meta) {
  if (!meta || !meta.src) return;
  const clean = {
    src: meta.src,
    zoom: Number(meta.zoom) || 1,
    normX: Number(meta.normX) || 0,
    normY: Number(meta.normY) || 0,
  };
  cropMemCache[type] = clean;
  try {
    const db = await openCropDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CROP_STORE, 'readwrite');
      tx.objectStore(CROP_STORE).put(clean, type);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback в localStorage, если IndexedDB недоступен
    const all = readJSON(CROP_SRC_KEY, {}) || {};
    all[type] = clean;
    writeJSON(CROP_SRC_KEY, all);
  }
}

export async function clearCropMeta(type) {
  delete cropMemCache[type];
  try {
    const db = await openCropDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CROP_STORE, 'readwrite');
      tx.objectStore(CROP_STORE).delete(type);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
  const all = readJSON(CROP_SRC_KEY, {}) || {};
  if (type in all) {
    delete all[type];
    writeJSON(CROP_SRC_KEY, all);
  }
}

// --- История выпавших случайных тайтлов ---
const RANDOM_HISTORY_KEY = 'aninovinki_random_history_v1';

export function getRandomHistory() {
  const list = readJSON(RANDOM_HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function addRandomHistory(item) {
  if (!item || !item.id) return [];
  const list = getRandomHistory().filter(x => x.key !== item.key);
  list.unshift({
    key: item.key,
    mediaType: item.mediaType || 'anime',
    source: item.source || 'shiki',
    id: String(item.id),
    title: item.title || item.titleRu || 'Без названия',
    poster: item.poster || '',
    score: item.score || null,
    format: item.format || '',
    seasonRu: item.seasonRu || '',
    rolledAt: Date.now(),
  });
  const trimmed = list.slice(0, 40);
  writeJSON(RANDOM_HISTORY_KEY, trimmed);
  return trimmed;
}

export function clearRandomHistory() {
  writeJSON(RANDOM_HISTORY_KEY, []);
}

// --- Тир-лист (тайтлы и персонажи) ---
const TIERLIST_KEY = 'aninovinki_tierlist_v1';
export const TIER_IDS = ['S', 'A', 'B', 'C', 'D'];
export const DEFAULT_TIERS = [
  { id: 'S', label: 'S', color: '#ff7f7f' },
  { id: 'A', label: 'A', color: '#ffbf7f' },
  { id: 'B', label: 'B', color: '#ffdf7f' },
  { id: 'C', label: 'C', color: '#bfff7f' },
  { id: 'D', label: 'D', color: '#7fbfff' },
];

function normalizeTierDefs(rawDefs) {
  if (!Array.isArray(rawDefs) || !rawDefs.length) return DEFAULT_TIERS.map(t => ({ ...t }));
  const seen = new Set();
  const out = [];
  for (const t of rawDefs) {
    const id = typeof t?.id === 'string' && t.id && !BAD_KEYS.has(t.id) ? t.id : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label: String(t.label || id).slice(0, 24),
      color: /^#[0-9a-fA-F]{6}$/.test(t.color || '') ? t.color : '#a78bfa',
    });
  }
  return out.length ? out : DEFAULT_TIERS.map(t => ({ ...t }));
}

function emptyTierBuckets(defs = DEFAULT_TIERS) {
  const out = {};
  for (const t of defs) out[t.id] = [];
  return out;
}

function normalizeTierBuckets(raw, defs = DEFAULT_TIERS) {
  const out = emptyTierBuckets(defs);
  if (!raw || typeof raw !== 'object') return out;
  const used = new Set();
  for (const t of defs) {
    const arr = Array.isArray(raw[t.id]) ? raw[t.id] : [];
    for (const k of arr) {
      if (typeof k === 'string' && k && !BAD_KEYS.has(k) && !used.has(k)) {
        used.add(k);
        out[t.id].push(k);
      }
    }
  }
  return out;
}

function normalizeOneTierList(raw, fallbackId = 'default', fallbackName = 'Основной тир-лист') {
  const titleTiers = normalizeTierDefs(raw?.tierDefs?.titles);
  const charTiers = normalizeTierDefs(raw?.tierDefs?.characters);
  const id = typeof raw?.id === 'string' && raw.id ? raw.id : fallbackId;
  return {
    id,
    name: String(raw?.name || fallbackName).slice(0, 40),
    tierDefs: { titles: titleTiers, characters: charTiers },
    titles: normalizeTierBuckets(raw?.titles, titleTiers),
    characters: normalizeTierBuckets(raw?.characters, charTiers),
    extraTitles: (Array.isArray(raw?.extraTitles) ? raw.extraTitles : []).filter(t => isSafeKey(t?.key) && t.title),
    hiddenChars: (Array.isArray(raw?.hiddenChars) ? raw.hiddenChars : []).filter(isSafeKey),
    hiddenTitles: (Array.isArray(raw?.hiddenTitles) ? raw.hiddenTitles : []).filter(isSafeKey),
    poolTitles: Array.isArray(raw?.poolTitles) ? raw.poolTitles.filter(k => typeof k === 'string' && k) : [],
    poolChars: Array.isArray(raw?.poolChars) ? raw.poolChars.filter(k => typeof k === 'string' && k) : [],
  };
}

export function tierCharacterSection(character) {
  const media = character?.fromTitle?.mediaType || character?.mediaType;
  return isReadMedia(media) ? media : 'anime';
}

export function tierCharacterKey(character) {
  return `${tierCharacterSection(character)}:${character.source || 'shiki'}:${character.id}`;
}

function readTierStore() {
  const raw = readJSON(TIERLIST_KEY, null);
  const savedChars = {};
  const oldKeys = new Map();
  if (raw?.savedChars && typeof raw.savedChars === 'object') {
    for (const [k, v] of Object.entries(raw.savedChars)) {
      if (!isSafeKey(k) || !v?.id || !v.name) continue;
      const key = tierCharacterKey(v);
      oldKeys.set(k, key);
      savedChars[key] = { ...v, key, mediaType: tierCharacterSection(v) };
    }
  }
  const dismissedChars = Array.isArray(raw?.dismissedChars)
    ? raw.dismissedChars.filter(k => typeof k === 'string').map(k => oldKeys.get(k) || (k.split(':').length === 2 ? `anime:${k}` : k)) : [];
  let lists = [];
  if (Array.isArray(raw?.lists) && raw.lists.length) {
    lists = raw.lists.map((l, idx) => normalizeOneTierList(l, `tl_${idx}`, `Тир-лист ${idx + 1}`));
  } else {
    lists = [normalizeOneTierList(raw, 'default', 'Основной тир-лист')];
  }
  for (const list of lists) {
    for (const tier of list.tierDefs.characters) {
      list.characters[tier.id] = list.characters[tier.id].map(key => oldKeys.get(key) || key);
    }
    list.characters = normalizeTierBuckets(list.characters, list.tierDefs.characters);
    list.poolChars = [...new Set(list.poolChars.map(key => oldKeys.get(key) || key))];
  }
  const activeListId = lists.some(l => l.id === raw?.activeListId) ? raw.activeListId : lists[0].id;
  return { lists, activeListId, savedChars, dismissedChars };
}

function writeTierStore(store, triggerCloud = true) {
  writeJSON(TIERLIST_KEY, {
    lists: store.lists.map(l => normalizeOneTierList(l, l.id, l.name)),
    activeListId: store.activeListId,
    savedChars: store.savedChars || {},
    dismissedChars: Array.isArray(store.dismissedChars) ? store.dismissedChars.slice(-300) : [],
  });
  if (triggerCloud && onListChangeCb) onListChangeCb();
}

export function getTierList() {
  const store = readTierStore();
  const active = store.lists.find(l => l.id === store.activeListId) || store.lists[0];
  return {
    id: active.id,
    name: active.name,
    tierDefs: active.tierDefs,
    titles: active.titles,
    characters: active.characters,
    extraTitles: active.extraTitles,
    hiddenChars: active.hiddenChars,
    hiddenTitles: active.hiddenTitles,
    poolTitles: active.poolTitles,
    poolChars: active.poolChars,
    savedChars: store.savedChars,
    dismissedChars: store.dismissedChars,
    allLists: store.lists.map(l => ({ id: l.id, name: l.name })),
    activeListId: store.activeListId,
  };
}

export function saveTierList(tl) {
  const store = readTierStore();
  const targetId = tl?.id || store.activeListId;
  const idx = store.lists.findIndex(l => l.id === targetId);
  if (idx >= 0) {
    store.lists[idx] = normalizeOneTierList({
      id: targetId,
      name: tl?.name || store.lists[idx].name,
      tierDefs: tl?.tierDefs || store.lists[idx].tierDefs,
      titles: tl?.titles || store.lists[idx].titles,
      characters: tl?.characters || store.lists[idx].characters,
      extraTitles: tl?.extraTitles ?? store.lists[idx].extraTitles,
      hiddenChars: tl?.hiddenChars ?? store.lists[idx].hiddenChars,
      hiddenTitles: tl?.hiddenTitles ?? store.lists[idx].hiddenTitles,
      poolTitles: tl?.poolTitles ?? store.lists[idx].poolTitles,
      poolChars: tl?.poolChars ?? store.lists[idx].poolChars,
    });
  }
  if (tl?.savedChars) store.savedChars = tl.savedChars;
  if (tl?.dismissedChars) store.dismissedChars = tl.dismissedChars;
  writeTierStore(store);
}

export function changeTierTitle(item, include) {
  const tl = getTierList();
  tl.extraTitles = tl.extraTitles.filter(title => title.key !== item.key);
  tl.hiddenTitles = tl.hiddenTitles.filter(key => key !== item.key);
  tl.poolTitles = tl.poolTitles.filter(key => key !== item.key);
  if (include) {
    if (!userList[item.key]) tl.extraTitles.push(item);
    tl.poolTitles.push(item.key);
  } else {
    tl.hiddenTitles.push(item.key);
    for (const keys of Object.values(tl.titles)) {
      const index = keys.indexOf(item.key);
      if (index !== -1) keys.splice(index, 1);
    }
    const linked = key => characterFromTitle(tl.savedChars[key], item);
    for (const ch of Object.values(tl.savedChars)) {
      if (ch.fromTitle && !ch.fromTitle.key && characterFromTitle(ch, item)) ch.fromTitle.key = item.key;
    }
    tl.poolChars = tl.poolChars.filter(key => !linked(key));
    for (const tier of tl.tierDefs.characters) tl.characters[tier.id] = tl.characters[tier.id].filter(key => !linked(key));
  }
  saveTierList(tl);
}

function characterFromTitle(character, item) {
  if (item && character?.titleKeys?.includes(item.key)) return true;
  const title = character?.fromTitle;
  if (!title || !item) return false;
  if (title.key) return title.key === item.key;
  const id = title.source === 'shiki' ? item.shikiId || item.malId : title.source === 'anilist' ? item.alId : null;
  return tierCharacterSection(character) === item.mediaType && String(id || (item.source === title.source ? item.id : '')) === String(title.id);
}

export function toggleTierListPoolItem(kind, itemKey) {
  if (!isSafeKey(itemKey)) return getTierList();
  const tl = getTierList();
  const field = kind === 'characters' ? 'poolChars' : 'poolTitles';
  const arr = tl[field] || [];
  if (arr.includes(itemKey)) {
    tl[field] = arr.filter(k => k !== itemKey);
    const defs = tl.tierDefs[kind];
    for (const t of defs) {
      tl[kind][t.id] = (tl[kind][t.id] || []).filter(k => k !== itemKey);
    }
  } else {
    tl[field] = [...arr, itemKey];
  }
  saveTierList(tl);
  return getTierList();
}

export function createNewTierList(name) {
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) return getTierList();
  const store = readTierStore();
  const id = `tl_${Date.now().toString(36)}`;
  store.lists.push(normalizeOneTierList({ id, name: clean }, id, clean));
  store.activeListId = id;
  writeTierStore(store);
  return getTierList();
}

export function switchTierList(listId) {
  const store = readTierStore();
  if (store.lists.some(l => l.id === listId)) {
    store.activeListId = listId;
    writeTierStore(store);
  }
  return getTierList();
}

export function deleteCustomTierList(listId) {
  const store = readTierStore();
  if (store.lists.length <= 1) return getTierList();
  store.lists = store.lists.filter(l => l.id !== listId);
  if (!store.lists.some(l => l.id === store.activeListId)) {
    store.activeListId = store.lists[0].id;
  }
  writeTierStore(store);
  return getTierList();
}

export function setTierPlacement(kind, itemKey, targetTier, insertBeforeKey = null) {
  if (!isSafeKey(itemKey) || (kind !== 'titles' && kind !== 'characters')) return getTierList();
  const tl = getTierList();
  const defs = tl.tierDefs[kind];
  const buckets = tl[kind];
  for (const t of defs) {
    buckets[t.id] = (buckets[t.id] || []).filter(k => k !== itemKey);
  }
  if (defs.some(t => t.id === targetTier)) {
    const arr = buckets[targetTier] || (buckets[targetTier] = []);
    const idx = insertBeforeKey ? arr.indexOf(insertBeforeKey) : -1;
    if (idx >= 0) arr.splice(idx, 0, itemKey);
    else arr.push(itemKey);
  }
  saveTierList(tl);
  return tl;
}

export function resetTierList(kind, media = 'anime') {
  if (kind !== 'titles' && kind !== 'characters') return getTierList();
  const tl = getTierList();
  if (kind === 'characters') {
    for (const tier of tl.tierDefs.characters) {
      tl.characters[tier.id] = tl.characters[tier.id].filter(key => tierCharacterSection(tl.savedChars[key]) !== media);
    }
  } else {
    tl.titles = emptyTierBuckets(tl.tierDefs.titles);
  }
  saveTierList(tl);
  return tl;
}

export function clearAllTierItems(kind, keys = []) {
  if ((kind !== 'titles' && kind !== 'characters') || !Array.isArray(keys) || !keys.length) return getTierList();
  const tl = getTierList();
  const keySet = new Set(keys.filter(isSafeKey));
  if (!keySet.size) return tl;
  if (kind === 'titles') {
    tl.extraTitles = tl.extraTitles.filter(t => !keySet.has(t.key));
    tl.poolTitles = tl.poolTitles.filter(k => !keySet.has(k));
    tl.hiddenTitles = [...new Set([...tl.hiddenTitles, ...keySet])];
    for (const t of tl.tierDefs.titles) {
      tl.titles[t.id] = (tl.titles[t.id] || []).filter(k => !keySet.has(k));
    }
  } else {
    tl.poolChars = tl.poolChars.filter(k => !keySet.has(k));
    tl.hiddenChars = [...new Set([...tl.hiddenChars, ...keySet])];
    for (const t of tl.tierDefs.characters) {
      tl.characters[t.id] = (tl.characters[t.id] || []).filter(k => !keySet.has(k));
    }
  }
  saveTierList(tl);
  return tl;
}

export function addCustomTier(kind, label, color = '#a78bfa') {
  if (kind !== 'titles' && kind !== 'characters') return null;
  const clean = String(label || '').trim().slice(0, 24);
  if (!clean) return null;
  const tl = getTierList();
  const id = `c_${Date.now().toString(36)}`;
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#a78bfa';
  tl.tierDefs[kind].push({ id, label: clean, color: safeColor });
  tl[kind][id] = [];
  saveTierList(tl);
  return tl;
}

export function removeCustomTier(kind, tierId) {
  if (kind !== 'titles' && kind !== 'characters') return getTierList();
  const tl = getTierList();
  if (tl.tierDefs[kind].length <= 1) return tl;
  tl.tierDefs[kind] = tl.tierDefs[kind].filter(t => t.id !== tierId);
  delete tl[kind][tierId];
  saveTierList(tl);
  return tl;
}

export function moveTierRow(kind, tierId, targetIndex) {
  if (kind !== 'titles' && kind !== 'characters') return getTierList();
  const tl = getTierList();
  const defs = tl.tierDefs[kind];
  if (!Array.isArray(defs) || defs.length < 2) return tl;
  const fromIdx = defs.findIndex(t => t.id === tierId);
  const toIdx = Math.max(0, Math.min(defs.length - 1, Number(targetIndex)));
  if (fromIdx < 0 || !Number.isInteger(toIdx) || fromIdx === toIdx) return tl;
  const [moved] = defs.splice(fromIdx, 1);
  defs.splice(toIdx, 0, moved);
  saveTierList(tl);
  return tl;
}

export function isCharSavedForTier(charKey, tl = getTierList()) {
  if (!isSafeKey(charKey)) return false;
  const character = tl.savedChars[charKey];
  if (!character || tl.hiddenChars.includes(charKey)) return false;
  if (!tl.poolChars.includes(charKey) && tl.hiddenTitles.some(key => key === character.fromTitle?.key
    || character.titleKeys?.includes(key) || characterFromTitle(character, userList[key]))) return false;
  if (tl.id === 'default' || tl.poolChars.includes(charKey)) return true;
  const title = character.fromTitle;
  return Boolean(title?.id && tl.poolTitles.some(key => {
    const entry = userList[key] || tl.extraTitles.find(item => item.key === key);
    return entry && entry.mediaType === tierCharacterSection(character) && (
      title.key === key || String(entry.shikiId || entry.malId || entry.id) === String(title.id)
    );
  }));
}

export function toggleCharForTier(ch) {
  if (!ch?.id) return { saved: false, tierList: getTierList() };
  const key = tierCharacterKey(ch);
  const tl = getTierList();
  if (isCharSavedForTier(key, tl)) {
    tl.hiddenChars.push(key);
    tl.poolChars = tl.poolChars.filter(candidate => candidate !== key);
    for (const tid of Object.keys(tl.characters)) {
      tl.characters[tid] = tl.characters[tid].filter(k => k !== key);
    }

    saveTierList(tl);
    return { saved: false, tierList: tl };
  }
  tl.hiddenChars = tl.hiddenChars.filter(candidate => candidate !== key);
  if (!tl.poolChars.includes(key)) tl.poolChars.push(key);
  tl.dismissedChars = tl.dismissedChars.filter(k => k !== key);
  tl.savedChars[key] = {
    ...tl.savedChars[key],
    key,
    id: String(ch.id),
    source: ch.source || 'shiki',
    name: ch.name || 'Персонаж',
    image: ch.image || '',
    mediaType: tierCharacterSection(ch),
    fromTitle: ch.fromTitle || tl.savedChars[key]?.fromTitle || null,
  };
  saveTierList(tl);
  return { saved: true, tierList: tl };
}

export function addCharsBatchForTier(chars) {
  if (!Array.isArray(chars) || !chars.length) return 0;
  const tl = getTierList();
  const dismissed = new Set(tl.dismissedChars);
  let changed = false;
  for (const ch of chars) {
    if (!ch?.id) continue;
    const key = tierCharacterKey(ch);
    if (dismissed.has(key)) continue;
    if (tl.savedChars[key]) {
      const saved = tl.savedChars[key];
      if (ch.fromTitle?.key && saved.fromTitle?.key !== ch.fromTitle.key && !saved.titleKeys?.includes(ch.fromTitle.key)) {
        saved.titleKeys = [...(saved.titleKeys || []), ch.fromTitle.key];
        changed = true;
      }
      if (!tl.savedChars[key].fromTitle && ch.fromTitle) {
        tl.savedChars[key].fromTitle = ch.fromTitle;
        changed = true;
      }
      continue;
    }
    tl.savedChars[key] = {
      key,
      id: String(ch.id),
      source: ch.source || 'shiki',
      name: ch.name || 'Персонаж',
      image: ch.image || '',
      mediaType: tierCharacterSection(ch),
      fromTitle: ch.fromTitle || tl.savedChars[key]?.fromTitle || null,
    };
    changed = true;
  }
  if (changed) saveTierList(tl);
  return changed ? 1 : 0;
}

// --- Рандомное колесо выбора тайтла и его история ---
const WHEEL_KEY = 'aninovinki_wheel_v1';
const WHEEL_HIST_KEY = 'aninovinki_wheel_history_v1';

export function getWheelItems() {
  const arr = readJSON(WHEEL_KEY, []);
  return Array.isArray(arr) ? arr.filter(x => x && x.key && x.title) : [];
}

export function saveWheelItems(items, triggerCloud = true) {
  const clean = Array.isArray(items) ? items.slice(0, 32) : [];
  writeJSON(WHEEL_KEY, clean);
  if (triggerCloud && onListChangeCb) onListChangeCb();
  return clean;
}

export function getWheelHistory() {
  const arr = readJSON(WHEEL_HIST_KEY, []);
  return Array.isArray(arr) ? arr.filter(x => x && x.id && x.title) : [];
}

export function addWheelHistory(entry) {
  if (!entry || !entry.title) return getWheelHistory();
  const list = getWheelHistory();
  list.unshift({
    id: `wh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    key: entry.key || '',
    source: entry.source || 'shiki',
    openId: String(entry.id || entry.openId || ''),
    mediaType: entry.mediaType || 'anime',
    title: String(entry.title).slice(0, 120),
    poster: entry.poster || '',
    outcome: entry.outcome === 'eliminated' ? 'eliminated' : 'winner',
    at: Date.now(),
  });
  const trimmed = list.slice(0, 50);
  writeJSON(WHEEL_HIST_KEY, trimmed);
  if (onListChangeCb) onListChangeCb();
  return trimmed;
}

export function removeWheelHistoryItem(id) {
  const next = getWheelHistory().filter(x => x.id !== id);
  writeJSON(WHEEL_HIST_KEY, next);
  if (onListChangeCb) onListChangeCb();
  return next;
}

export function clearWheelHistory() {
  writeJSON(WHEEL_HIST_KEY, []);
  if (onListChangeCb) onListChangeCb();
  return [];
}

// --- Пользовательские списки (подборки в «Моих списках») ---
const CUSTOM_LISTS_KEY = 'aninovinki_custom_lists_v1';

function normalizeCustomLists(raw) {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set();
  const out = [];
  for (const l of raw) {
    if (!l || typeof l !== 'object') continue;
    const id = typeof l.id === 'string' && isSafeKey(l.id) ? l.id.slice(0, 48) : '';
    const name = typeof l.name === 'string' ? l.name.trim().slice(0, 36) : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);
    const items = Array.isArray(l.items)
      ? [...new Set(l.items.filter(k => isSafeKey(k)))]
      : [];
    out.push({
      id,
      name,
      items,
      updatedAt: Number(l.updatedAt) || Date.now(),
    });
    if (out.length >= 30) break;
  }
  return out;
}

export function getCustomLists() {
  return normalizeCustomLists(readJSON(CUSTOM_LISTS_KEY, []));
}

export function getCustomListById(id) {
  return getCustomLists().find(l => l.id === id) || null;
}

function saveCustomLists(lists, triggerCloud = true) {
  const clean = normalizeCustomLists(lists);
  writeJSON(CUSTOM_LISTS_KEY, clean);
  if (triggerCloud && onListChangeCb) onListChangeCb(userList);
  return clean;
}

export function createCustomList(name) {
  const clean = String(name || '').trim().slice(0, 36);
  if (!clean) return { error: 'Введите название списка' };
  const lists = getCustomLists();
  if (lists.length >= 30) return { error: 'Можно создать до 30 своих списков' };
  if (lists.some(l => l.name.toLowerCase() === clean.toLowerCase())) {
    return { error: 'Список с таким названием уже есть' };
  }
  const created = {
    id: `cl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    name: clean,
    items: [],
    updatedAt: Date.now(),
  };
  saveCustomLists([...lists, created]);
  return { list: created };
}

export function deleteCustomList(id) {
  const lists = getCustomLists();
  const next = lists.filter(l => l.id !== id);
  if (next.length !== lists.length) saveCustomLists(next);
  return next;
}

function removeKeyFromCustomLists(key) {
  const lists = getCustomLists();
  let changed = false;
  const now = Date.now();
  const next = lists.map(l => {
    if (!l.items.includes(key)) return l;
    changed = true;
    return { ...l, items: l.items.filter(k => k !== key), updatedAt: now };
  });
  if (changed) writeJSON(CUSTOM_LISTS_KEY, next);
}

export function toggleTitleInCustomList(listId, itemOrKey) {
  const key = typeof itemOrKey === 'string' ? itemOrKey : itemOrKey?.key;
  if (!isSafeKey(key)) return { added: false, list: null };
  const lists = getCustomLists();
  const idx = lists.findIndex(l => l.id === listId);
  if (idx < 0) return { added: false, list: null };
  const list = lists[idx];
  const exists = list.items.includes(key);
  if (exists) {
    list.items = list.items.filter(k => k !== key);
    list.updatedAt = Date.now();
    saveCustomLists(lists);
    if (userList[key] && !userList[key].listStatus && !userList[key].favorite && getTitleCustomLists(key).length === 0) {
      setListEntry(userList[key], { remove: true }, false);
      writeJSON(LIST_KEY, userList);
    }
    return { added: false, list };
  }
  if (!userList[key] && itemOrKey && typeof itemOrKey === 'object') {
    setListEntry(itemOrKey, { listStatus: '', keepEntry: true }, false);
    writeJSON(LIST_KEY, userList);
  }
  list.items = [...list.items, key];
  list.updatedAt = Date.now();
  saveCustomLists(lists);
  return { added: true, list };
}

export function getTitleCustomLists(key) {
  if (!isSafeKey(key)) return [];
  return getCustomLists().filter(l => l.items.includes(key)).map(l => l.id);
}

function mergeImportedCustomLists(importedRaw) {
  const incoming = normalizeCustomLists(importedRaw);
  if (!incoming.length) return false;
  const current = getCustomLists();
  let changed = false;
  for (const inc of incoming) {
    const existing = current.find(l => l.id === inc.id || l.name.toLowerCase() === inc.name.toLowerCase());
    if (existing) {
      const mergedKeys = [...new Set([...existing.items, ...inc.items])];
      if (mergedKeys.length !== existing.items.length) {
        existing.items = mergedKeys;
        existing.updatedAt = Date.now();
        changed = true;
      }
    } else if (current.length < 30) {
      current.push(inc);
      changed = true;
    }
  }
  if (changed) writeJSON(CUSTOM_LISTS_KEY, current);
  return changed;
}

function normalizeOneEpReview(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawScore = Number(raw.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(10, Math.round(rawScore))) : 0;
  const note = typeof raw.note === 'string' ? raw.note.slice(0, 500) : '';
  if (score === 0 && !note.trim()) return null;
  const updatedAt = finiteNumber(raw.updatedAt, Date.now());
  return { score, note, updatedAt };
}

function normalizeEpisodeReviews(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let titleCount = 0;
  for (const [titleKey, eps] of Object.entries(raw)) {
    if (titleCount >= 5000) break;
    if (!isSafeKey(titleKey) || !eps || typeof eps !== 'object' || Array.isArray(eps)) continue;
    const cleanEps = {};
    for (const [epKey, rec] of Object.entries(eps)) {
      const epNum = Math.floor(Number(epKey));
      if (!Number.isFinite(epNum) || epNum < 1 || epNum > 20000) continue;
      const norm = normalizeOneEpReview(rec);
      if (norm) cleanEps[String(epNum)] = norm;
    }
    if (Object.keys(cleanEps).length) {
      out[titleKey] = cleanEps;
      titleCount += 1;
    }
  }
  return out;
}

const epReviewsStore = normalizeEpisodeReviews(readJSON(EP_REVIEWS_KEY, {}));

export function getAllEpisodeReviews() {
  const copy = {};
  for (const [titleKey, eps] of Object.entries(epReviewsStore)) {
    const epCopy = {};
    for (const [epKey, rec] of Object.entries(eps)) {
      epCopy[epKey] = { ...rec };
    }
    copy[titleKey] = epCopy;
  }
  return copy;
}

export function getEpisodeReviews(key) {
  if (!isSafeKey(key) || !epReviewsStore[key]) return {};
  return epReviewsStore[key];
}

export function getEpisodeReviewStats(key) {
  const eps = getEpisodeReviews(key);
  let count = 0;
  let ratedCount = 0;
  let scoreSum = 0;
  let maxEp = 0;
  for (const [epKey, rec] of Object.entries(eps)) {
    if (!rec) continue;
    count += 1;
    const epNum = Number(epKey) || 0;
    if (epNum > maxEp) maxEp = epNum;
    if (rec.score > 0) {
      ratedCount += 1;
      scoreSum += rec.score;
    }
  }
  const avgScore = ratedCount > 0 ? Math.round((scoreSum / ratedCount) * 10) / 10 : 0;
  return { count, ratedCount, avgScore, maxEp };
}

export function setEpisodeReview(key, epNum, patch = {}) {
  if (!isSafeKey(key)) return null;
  const num = Math.floor(Number(epNum));
  if (!Number.isFinite(num) || num < 1 || num > 20000) return null;
  const epKey = String(num);
  const prev = epReviewsStore[key]?.[epKey] || { score: 0, note: '', updatedAt: 0 };
  const nextRaw = {
    score: patch.score !== undefined ? patch.score : prev.score,
    note: patch.note !== undefined ? patch.note : prev.note,
    updatedAt: Date.now(),
  };
  const next = normalizeOneEpReview(nextRaw);
  if (next) {
    if (!epReviewsStore[key]) epReviewsStore[key] = {};
    epReviewsStore[key][epKey] = next;
  } else if (epReviewsStore[key]) {
    delete epReviewsStore[key][epKey];
    if (!Object.keys(epReviewsStore[key]).length) delete epReviewsStore[key];
  }
  writeJSON(EP_REVIEWS_KEY, epReviewsStore);
  if (onListChangeCb) onListChangeCb(userList);
  return next;
}

function mergeImportedEpisodeReviews(raw) {
  const clean = normalizeEpisodeReviews(raw);
  let changed = false;
  for (const [titleKey, eps] of Object.entries(clean)) {
    if (!epReviewsStore[titleKey]) epReviewsStore[titleKey] = {};
    for (const [epKey, rec] of Object.entries(eps)) {
      const existing = epReviewsStore[titleKey][epKey];
      if (!existing || (rec.updatedAt || 0) >= (existing.updatedAt || 0)) {
        if (!existing || existing.score !== rec.score || existing.note !== rec.note) {
          epReviewsStore[titleKey][epKey] = { ...rec };
          changed = true;
        }
      }
    }
  }
  if (changed) writeJSON(EP_REVIEWS_KEY, epReviewsStore);
  return changed;
}

export function getCloudExtras() {
  return {
    dates: { ...userDates },
    tierList: readTierStore(),
    customLists: getCustomLists(),
    wheelItems: getWheelItems(),
    wheelHistory: getWheelHistory(),
    episodeReviews: getAllEpisodeReviews(),
  };
}

export function mergeRemoteExtras(data) {
  if (!data || typeof data !== 'object') return;
  if (data.dates && typeof data.dates === 'object') {
    for (const [k, v] of Object.entries(data.dates)) {
      if (isSafeKey(k) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
        userDates[k] = v;
      }
    }
    writeJSON(DATES_KEY, userDates);
  }
  if (data.tierList && typeof data.tierList === 'object') {
    const remoteTl = data.tierList;
    const savedChars = {};
    if (remoteTl.savedChars && typeof remoteTl.savedChars === 'object') {
      for (const [k, v] of Object.entries(remoteTl.savedChars)) {
        if (isSafeKey(k) && v && v.id && v.name) savedChars[k] = v;
      }
    }
    const lists = Array.isArray(remoteTl.lists) && remoteTl.lists.length
      ? remoteTl.lists.map((l, idx) => normalizeOneTierList(l, `tl_${idx}`, `Тир-лист ${idx + 1}`))
      : [normalizeOneTierList(remoteTl, 'default', 'Основной тир-лист')];
    const activeListId = lists.some(l => l.id === remoteTl.activeListId) ? remoteTl.activeListId : lists[0].id;
    writeTierStore({
      lists,
      activeListId,
      savedChars,
      dismissedChars: Array.isArray(remoteTl.dismissedChars) ? remoteTl.dismissedChars : [],
    }, false);
  }
  if (Array.isArray(data.customLists)) {
    writeJSON(CUSTOM_LISTS_KEY, normalizeCustomLists(data.customLists));
  }
  if (Array.isArray(data.wheelItems)) {
    saveWheelItems(data.wheelItems.filter(x => x && x.key && x.title), false);
  }
  if (Array.isArray(data.wheelHistory)) {
    writeJSON(WHEEL_HIST_KEY, data.wheelHistory.filter(x => x && x.id && x.title).slice(0, 50));
  }
  if (data.episodeReviews && typeof data.episodeReviews === 'object') {
    const clean = normalizeEpisodeReviews(data.episodeReviews);
    for (const k of Object.keys(epReviewsStore)) delete epReviewsStore[k];
    Object.assign(epReviewsStore, clean);
    writeJSON(EP_REVIEWS_KEY, epReviewsStore);
  }
}
