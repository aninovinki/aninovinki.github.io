import { LIB_SITES, parseLibTitleUrl, safeImageUrl } from './utils.js?v=104';

const API_URL = 'https://api.cdnlibs.org/api';
const SITES = new Map(Object.entries(LIB_SITES).map(([host, site]) => [site.id, { ...site, host }]));
const STATUS_BY_FOLDER = new Map([
  [1, 'watching'], [2, 'planned'], [3, 'dropped'], [4, 'completed'],
  [21, 'watching'], [22, 'planned'], [23, 'dropped'], [24, 'completed'], [26, 'watching'], [27, 'on_hold'],
]);

function readProfileInput(input) {
  const value = String(input || '').trim().replace(/^@/, '');
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^(?:www\.|v5\.)/, '');
      const match = url.pathname.match(/^\/(?:ru\/)?user\/(\d{1,12})(?:\/|$)/i);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port && Object.hasOwn(LIB_SITES, host) && match) return { id: match[1] };
    } catch {}
    throw new Error('Вставьте ссылку на профиль Lib или введите никнейм.');
  }
  if (!value || value.length > 100) throw new Error('Введите никнейм Lib.');
  return { nickname: value };
}

async function getPublicData(path, query, siteId, signal) {
  const url = `${API_URL}${path}${query ? `?${new URLSearchParams(query)}` : ''}`;
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'Site-Id': String(siteId) }, credentials: 'omit', signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Не удалось подключиться к Lib. Попробуйте ещё раз чуть позже.');
  }
  if (response.status === 404) throw new Error('Профиль или список Lib не найден. Проверьте никнейм.');
  if ([401, 403].includes(response.status)) throw new Error('Lib не открыл этот список для импорта. Проверьте доступность закладок в настройках профиля.');
  if (response.status === 429) throw new Error('Lib ограничил частоту запросов. Попробуйте чуть позже.');
  if (!response.ok || !response.headers.get('Content-Type')?.includes('json')) throw new Error('Lib временно не отдаёт списки. Попробуйте чуть позже.');
  return response.json();
}

async function findProfile(input, siteId, signal) {
  const { id, nickname } = readProfileInput(input);
  if (id) return (await getPublicData(`/user/${id}`, null, siteId, signal)).data;
  const normalized = nickname.normalize('NFKC').toLowerCase();
  const answer = await getPublicData('/user', { q: nickname }, siteId, signal);
  const exact = (Array.isArray(answer.data) ? answer.data : []).filter(user =>
    typeof user.username === 'string' && user.username.normalize('NFKC').toLowerCase() === normalized);
  if (exact.length > 1) throw new Error('Есть несколько профилей с таким ником. Вставьте ссылку на нужный профиль.');
  if (!exact.length) throw new Error('Профиль с таким ником не найден. Проверьте написание или вставьте ссылку на профиль.');
  return exact[0];
}

function folderStatus(folderId, folderName) {
  if (STATUS_BY_FOLDER.has(folderId)) return STATUS_BY_FOLDER.get(folderId);
  const name = String(folderName || '').toLowerCase();
  if (/брош|дроп/.test(name)) return 'dropped';
  if (/просмотрено|прочитано|заверш/.test(name)) return 'completed';
  if (/отлож|пауза/.test(name)) return 'on_hold';
  if (/смотрю|читаю/.test(name)) return 'watching';
  return 'planned';
}

function libCoverFields(cover) {
  const valid = value => {
    const url = safeImageUrl(value);
    return url.startsWith('https://') ? url : '';
  };
  const posterLarge = valid(cover?.default) || valid(cover?.md);
  const poster = valid(cover?.thumbnail) || posterLarge;
  return { ...(poster ? { poster } : {}), ...(posterLarge ? { posterLarge } : {}) };
}

export async function fetchLibTitleInfo(externalUrl, signal) {
  const title = parseLibTitleUrl(externalUrl);
  if (!title) return {};
  const url = new URL(title.externalUrl);
  const site = LIB_SITES[url.hostname];
  const slug = url.pathname.split('/').pop();
  const type = site.id === 5 ? 'anime' : 'manga';
  const answer = await getPublicData(`/${type}/${slug}`, { 'fields[]': 'releaseDate' }, site.id, signal);
  const data = answer.data;
  const link = data?.shikimori_href;
  const shikiId = typeof link === 'string' ? link.match(/^https?:\/\/shikimori\.(?:io|one|me)\/(?:animes|mangas)\/[a-z]?(\d+)(?:[/?#-]|$)/i)?.[1] : null;
  const alId = /^\d{1,10}$/.test(String(data?.anilist_id || '')) ? String(data.anilist_id) : null;
  return {
    ...libCoverFields(data?.cover), shikiId, alId,
    names: [data?.name, data?.rus_name, data?.eng_name].filter(name => typeof name === 'string' && name.trim()),
    year: Number(String(data?.releaseDate || '').slice(0, 4)) || null,
  };
}

export async function fetchLibChapterCount(externalUrl, signal) {
  const title = parseLibTitleUrl(externalUrl);
  if (!title || title.mediaType === 'anime') return 0;
  const url = new URL(title.externalUrl);
  const slug = url.pathname.split('/').pop();
  const answer = await getPublicData(`/manga/${slug}/chapters`, null, LIB_SITES[url.hostname].id, signal);
  // Нумерация может начинаться заново в каждом томе.
  return Array.isArray(answer.data) ? new Set(answer.data.filter(chapter => chapter?.id).map(chapter => String(chapter.id))).size : 0;
}

export async function findLibReadingTitle(item, signal) {
  const host = item.mediaType === 'ranobe' ? 'ranobelib.me' : 'mangalib.me';
  const site = LIB_SITES[host];
  const normalize = name => {
    const value = String(name || '').normalize('NFKC').toLowerCase().trim();
    return item.mediaType === 'ranobe' ? value.replace(/\s*\((?:новелла|ранобэ|light novel|novel)\)$/u, '') : value;
  };
  const names = [...new Set([item.titleRu, item.origTitle, item.title, item.titleEn].map(normalize).filter(Boolean))];
  if (!names.length) return '';
  const types = { manga: 'манга', manhwa: 'манхва', manhua: 'маньхуа' };
  const expectedType = types[item.mediaType];
  const webNovel = /\bwn\b|web[ -]?novel|веб[ -]?новелл/i;
  for (const q of names.slice(0, 2)) {
    const answer = await getPublicData('/manga', { q }, site.id, signal);
    const matches = (Array.isArray(answer.data) ? answer.data : []).filter(media =>
      Number(media?.site?.id ?? media?.site) === site.id && (!expectedType || normalize(media.type?.label) === expectedType)
      && (item.mediaType !== 'ranobe' || [media.name, media.rus_name, media.eng_name].some(name => webNovel.test(name)) === names.some(name => webNovel.test(name)))
      && [media.name, media.rus_name, media.eng_name].some(name => names.includes(normalize(name))));
    if (matches.length > 1) return '';
    if (matches.length) return parseLibTitleUrl(`https://${host}/ru/${site.path}/${matches[0].slug_url}`)?.externalUrl || '';
  }
  return '';
}

function normalizeBookmark(bookmark, site, folders) {
  const media = bookmark?.media;
  if (!media || typeof media.slug_url !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,179}$/i.test(media.slug_url)) return null;
  const mediaSite = Number(media.site?.id ?? media.site ?? media.site_id);
  if (mediaSite && mediaSite !== site.id) return null;
  const card = parseLibTitleUrl(`https://${site.host}/ru/${site.path}/${media.slug_url}`, media.rus_name || media.name || media.eng_name);
  if (!card) return null;
  const type = String(media.type?.label || media.type?.name || '').toLowerCase();
  if (site.id === 1) {
    if (type === 'манхва' || type === 'manhwa') card.mediaType = 'manhwa';
    if (type === 'маньхуа' || type === 'manhua') card.mediaType = 'manhua';
  }
  Object.assign(card, libCoverFields(media.cover));
  const folderId = Number(bookmark.status);
  const folder = folders.get(folderId);
  const favorite = [5, 25].includes(folderId) || Boolean(folder && /любим|избран/i.test(folder.name));
  const patch = favorite ? { favorite: true } : { listStatus: folderStatus(folderId, folder?.name) };
  const rating = Number(bookmark.rating?.value ?? bookmark.rating);
  if (rating > 0 && rating <= 10) patch.userScore = rating;
  const progress = Number(bookmark.progress?.episodes ?? bookmark.progress?.chapters);
  if (Number.isFinite(progress) && progress > 0) patch.watchedEp = Math.trunc(progress);
  return { card, patch };
}

export async function fetchLibUserLists(input, siteIds, signal, onProgress = () => {}) {
  const sites = [...new Set(siteIds.map(Number))].map(id => SITES.get(id)).filter(Boolean);
  if (!sites.length) throw new Error('Выберите хотя бы один Lib-сайт.');
  const profile = await findProfile(input, sites[0].id, signal);
  if (!profile || !/^\d{1,12}$/.test(String(profile.id))) throw new Error('Профиль Lib не найден.');
  if (profile.can_view_profile === false) throw new Error('Профиль закрыт. Откройте закладки в настройках Lib и повторите импорт.');
  const entries = new Map();
  const firstSite = sites[0];
  const commonFolders = await getPublicData(`/bookmarks/folder/${profile.id}`, null, firstSite.id, signal);
  if (!Array.isArray(commonFolders.data)) throw new Error('Lib не вернул доступные папки закладок.');
  const errors = [];
  for (const site of sites) {
    const folders = new Map(commonFolders.data.filter(folder => Array.isArray(folder?.site_ids) && folder.site_ids.map(Number).includes(site.id))
      .map(folder => [Number(folder.id), folder]));
    const visibleFolders = [...folders].filter(([, folder]) => Number(folder.count) > 0);
    try {
      for (const [status] of visibleFolders.length ? visibleFolders : [[0]]) {
        for (let page = 1; ; page++) {
          if (page > 250) throw new Error(`${site.label}: слишком много страниц. Часть списка уже загружена.`);
          onProgress({ site: site.label, page, count: entries.size });
          const result = await getPublicData('/bookmarks', { user_id: profile.id, status, page }, site.id, signal);
          if (!Array.isArray(result.data)) throw new Error(`${site.label}: неожиданный формат закладок.`);
          for (const bookmark of result.data) {
            const item = normalizeBookmark(bookmark.status == null && status ? { ...bookmark, status } : bookmark, site, folders);
            if (!item) continue;
            const previous = entries.get(item.card.key);
            entries.set(item.card.key, { card: item.card, patch: { ...previous?.patch, ...item.patch } });
          }
          if (!result.data.length || !(result.meta?.next_page_url || result.meta?.has_next_page || result.links?.next)) break;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push(`${site.label}: ${error.message}`);
    }
  }
  if (!entries.size && errors.length) throw new Error(errors[0]);
  return { nickname: profile.username || String(input).trim(), entries: [...entries.values()], errors };
}
