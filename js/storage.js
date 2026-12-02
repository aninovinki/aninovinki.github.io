import { LIST_STATUS_MAP } from './constants.js';

const LIST_KEY = 'aninovinki_mylist_v2';
const LEGACY_FAV_KEY = 'aninovinki_favs_v1';
const THEME_KEY = 'aninovinki_theme_v1';
const SRC_KEY = 'aninovinki_source_v1';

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

// Автоматическая миграция старого «Избранного» в новые списки просмотра
function loadInitialList() {
  const current = readJSON(LIST_KEY, null);
  if (current && typeof current === 'object') return current;

  const legacy = readJSON(LEGACY_FAV_KEY, null);
  if (legacy && typeof legacy === 'object') {
    const migrated = {};
    for (const [k, v] of Object.entries(legacy)) {
      migrated[k] = {
        ...v,
        listStatus: 'planned',
        watchedEp: 0,
        userScore: 0,
        updatedAt: v.savedAt || Date.now(),
      };
    }
    writeJSON(LIST_KEY, migrated);
    return migrated;
  }
  return {};
}

export const userList = loadInitialList();

export function persistList() {
  writeJSON(LIST_KEY, userList);
}

export function getListEntry(key) {
  return userList[key] || null;
}

export function setListEntry(item, patch) {
  const key = item.key;
  const prev = userList[key] || {
    key: item.key,
    source: item.source,
    id: item.id,
    title: item.title,
    origTitle: item.origTitle || '',
    poster: item.poster,
    score: item.score || null,
    format: item.format || '',
    status: item.status || '',
    statusRu: item.statusRu || '',
    episodes: item.episodes || null,
    episodesAired: item.episodesAired || null,
    seasonRu: item.seasonRu || '',
    genres: item.genres || [],
    listStatus: 'planned',
    watchedEp: 0,
    userScore: 0,
  };

  if (patch.listStatus === '') {
    delete userList[key];
    persistList();
    return null;
  }

  const next = {
    ...prev,
    title: item.title || prev.title,
    poster: item.poster || prev.poster,
    score: item.score ?? prev.score,
    episodes: item.episodes ?? prev.episodes,
    episodesAired: item.episodesAired ?? prev.episodesAired,
    ...patch,
    updatedAt: Date.now(),
  };

  // Если выбрали «Просмотрено» и известно число эпизодов — выставим прогресс
  if (patch.listStatus === 'completed' && next.episodes && next.watchedEp < next.episodes) {
    next.watchedEp = next.episodes;
  }
  if (next.watchedEp < 0) next.watchedEp = 0;
  if (next.episodes && next.watchedEp > next.episodes) next.watchedEp = next.episodes;

  userList[key] = next;
  persistList();
  return next;
}

export function exportListJSON() {
  const payload = {
    app: 'AniNovinki',
    version: 2,
    exportedAt: new Date().toISOString(),
    items: userList,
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
  let count = 0;
  for (const [k, raw] of Object.entries(items)) {
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.title) continue;
    const status = LIST_STATUS_MAP[raw.listStatus] ? raw.listStatus : 'planned';
    const key = raw.key || k;
    userList[key] = {
      key,
      source: raw.source === 'anilist' ? 'anilist' : 'shiki',
      id: String(raw.id),
      title: String(raw.title),
      origTitle: String(raw.origTitle || ''),
      poster: String(raw.poster || ''),
      score: raw.score ? Number(raw.score) : null,
      format: String(raw.format || ''),
      status: String(raw.status || ''),
      statusRu: String(raw.statusRu || ''),
      episodes: raw.episodes ? Number(raw.episodes) : null,
      episodesAired: raw.episodesAired ? Number(raw.episodesAired) : null,
      seasonRu: String(raw.seasonRu || ''),
      genres: Array.isArray(raw.genres) ? raw.genres.slice(0, 4) : [],
      listStatus: status,
      watchedEp: Math.max(0, Number(raw.watchedEp) || 0),
      userScore: Math.min(10, Math.max(0, Number(raw.userScore) || 0)),
      updatedAt: Number(raw.updatedAt) || Date.now(),
    };
    count++;
  }
  if (count === 0) throw new Error('В файле не найдено записей аниме.');
  persistList();
  return count;
}

export function getSavedTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch { return 'dark'; }
}
export function saveTheme(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
}

export function getSavedSource() {
  try { return localStorage.getItem(SRC_KEY) === 'anilist' ? 'anilist' : 'shiki'; } catch { return 'shiki'; }
}
export function saveSource(src) {
  try { localStorage.setItem(SRC_KEY, src); } catch {}
}
