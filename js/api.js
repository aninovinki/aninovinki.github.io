import {
  SHIKI_API, ANILIST_API, KITSU_API, PER_PAGE, CACHE_TTL, PLACEHOLDER_SVG,
  GENRES, MANGA_GENRES, AL_GENRE_RU, RU_STATUS, RU_FORMAT, RU_RATING, RU_ROLE, RU_RELATION,
  VIEWS, getViewsForMedia, isReadMedia,
} from './constants.js?v=112';
import {
  formatDate, formatDescription, formatSeasonStr, normalizeUrl,
  expandSearchCandidates, fuzzyTitleScore,
} from './utils.js?v=112';

const listCache = new Map();
const detailCache = new Map();
const charCache = new Map();
const bannerCache = new Map();
const inFlightRequests = new Map();
export const cardIndex = new Map();

const DETAIL_CACHE_TTL = 1000 * 60 * 30; // 30 минут для карточек тайтлов и баннеров
const SS_PREFIX_MAP = new Map([
  [listCache, 'anv_lc_v1:'],
  [detailCache, 'anv_dc_v1:'],
  [bannerCache, 'anv_bc_v1:'],
]);

function getCacheTTL(map) {
  return (map === detailCache || map === bannerCache || map === charCache) ? DETAIL_CACHE_TTL : CACHE_TTL;
}

function cacheGet(map, key) {
  const ttl = getCacheTTL(map);
  const entry = map.get(key);
  if (entry) {
    if (Date.now() - entry.ts > ttl) {
      map.delete(key);
    } else {
      return entry.val;
    }
  }
  const ssPrefix = SS_PREFIX_MAP.get(map);
  if (ssPrefix) {
    try {
      const raw = sessionStorage.getItem(ssPrefix + key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts <= ttl) {
          map.set(key, parsed);
          return parsed.val;
        }
        sessionStorage.removeItem(ssPrefix + key);
      }
    } catch {}
  }
  return null;
}

function cacheSet(map, key, val) {
  if (map.size > 150) map.delete(map.keys().next().value);
  const rec = { val, ts: Date.now() };
  map.set(key, rec);
  const ssPrefix = SS_PREFIX_MAP.get(map);
  if (ssPrefix) {
    try {
      sessionStorage.setItem(ssPrefix + key, JSON.stringify(rec));
    } catch {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith('anv_')) sessionStorage.removeItem(k);
        }
        sessionStorage.setItem(ssPrefix + key, JSON.stringify(rec));
      } catch {}
    }
  }
}

function raceWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      val => { signal.removeEventListener('abort', onAbort); resolve(val); },
      err => { signal.removeEventListener('abort', onAbort); reject(err); }
    );
  });
}

function runCoalesced(flightKey, signal, fn, { abortable = false } = {}) {
  const existing = inFlightRequests.get(flightKey);
  if (existing) return raceWithSignal(existing, signal);
  const p = Promise.resolve().then(() => fn(abortable ? signal : undefined)).finally(() => {
    if (inFlightRequests.get(flightKey) === p) inFlightRequests.delete(flightKey);
  });
  inFlightRequests.set(flightKey, p);
  return abortable ? p : raceWithSignal(p, signal);
}

// --- Лёгкие и детальные GraphQL-запросы ---
const SHIKI_LIST_Q = `
  query ($page: Int, $limit: Int, $search: String, $status: AnimeStatusString,
         $season: SeasonString, $order: OrderEnum, $genre: String,
         $kind: AnimeKindString, $score: Int, $rating: RatingString) {
    animes(page: $page, limit: $limit, search: $search, status: $status,
           season: $season, order: $order, genre: $genre, kind: $kind,
           score: $score, rating: $rating, censored: true) {
      id
      name
      russian
      kind
      score
      status
      episodes
      episodesAired
      season
      nextEpisodeAt
      poster { main2xUrl originalUrl mainUrl }
      genres { id russian }
    }
  }`;

const SHIKI_DETAIL_Q = `
  query ($ids: String) {
    animes(ids: $ids, limit: 1) {
      id
      name
      russian
      japanese
      kind
      score
      status
      episodes
      episodesAired
      duration
      airedOn { year month day }
      nextEpisodeAt
      season
      rating
      url
      description
      poster { originalUrl main2xUrl mainUrl }
      genres { id russian }
      studios { name }
      personRoles { rolesEn person { russian name } }
      screenshots { x332Url originalUrl }
      videos { url name kind }
      related {
        relationKind
        relationText
        anime {
          id
          name
          russian
          kind
          score
          season
          status
          airedOn { year month day }
          poster { originalUrl main2xUrl mainUrl }
        }
        manga {
          id
          name
          russian
          kind
          score
          status
          airedOn { year month day }
          poster { originalUrl main2xUrl mainUrl }
        }
      }
      characterRoles {
        rolesEn
        character { id name russian poster { originalUrl main2xUrl mainUrl } }
      }
    }
  }`;

const SHIKI_REL_FIELDS = `
  id
  related {
    relationKind
    relationText
    manga {
      id
      name
      russian
      kind
      score
      status
      airedOn { year month day }
      poster { originalUrl main2xUrl mainUrl }
    }
    anime {
      id
      name
      russian
      kind
      score
      season
      status
      airedOn { year month day }
      poster { originalUrl main2xUrl mainUrl }
    }
  }`;

const SHIKI_ANIME_REL_Q = `
  query ($ids: String, $limit: Int) {
    animes(ids: $ids, limit: $limit) { ${SHIKI_REL_FIELDS} }
  }`;

const SHIKI_MANGA_REL_Q = `
  query ($ids: String, $limit: Int) {
    mangas(ids: $ids, limit: $limit) { ${SHIKI_REL_FIELDS} }
  }`;

const AL_REL_ONLY_Q = `
  query ($id: Int) {
    Media(id: $id) {
      id
      relations {
        edges {
          relationType
          node {
            id
            type
            countryOfOrigin
            title { romaji english native }
            format
            status
            averageScore
            season
            seasonYear
            startDate { year month day }
            coverImage { extraLarge large }
          }
        }
      }
    }
  }`;

const SHIKI_BY_IDS_Q = `
  query ($ids: String, $limit: Int) {
    animes(ids: $ids, limit: $limit, censored: true) {
      id
      name
      russian
      kind
      score
      status
      episodes
      episodesAired
      season
      nextEpisodeAt
      poster { main2xUrl originalUrl mainUrl }
      genres { id russian }
    }
  }`;

const AL_LIST_Q = `
  query ($page: Int, $perPage: Int, $search: String, $season: MediaSeason,
         $seasonYear: Int, $status: MediaStatus, $sort: [MediaSort],
         $genre: String, $format: MediaFormat, $minScore: Int, $maxScore: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, isAdult: false, search: $search, season: $season,
            seasonYear: $seasonYear, status: $status, sort: $sort,
            genre: $genre, format: $format,
            averageScore_greater: $minScore, averageScore_lesser: $maxScore) {
        id
        idMal
        title { romaji english native }
        coverImage { extraLarge large }
        averageScore
        episodes
        status
        format
        genres
        season
        seasonYear
        nextAiringEpisode { airingAt episode }
      }
    }
  }`;

const AL_DETAIL_Q = `
  query ($id: Int, $idMal: Int) {
    Media(id: $id, idMal: $idMal, type: ANIME) {
      id
      idMal
      title { romaji english native }
      description(asHtml: false)
      coverImage { large extraLarge }
      bannerImage
      averageScore
      episodes
      duration
      status
      format
      genres
      season
      seasonYear
      siteUrl
      startDate { year month day }
      nextAiringEpisode { airingAt episode }
      studios(isMain: true) { nodes { name } }
      staff(sort: RELEVANCE, perPage: 10) {
        edges { role node { name { full } } }
      }
      trailer { id site }
      relations {
        edges {
          relationType
          node {
            id
            type
            countryOfOrigin
            title { romaji english native }
            format
            status
            averageScore
            season
            seasonYear
            startDate { year month day }
            coverImage { extraLarge large }
          }
        }
      }
      characters(sort: [ROLE, RELEVANCE], perPage: 18) {
        edges {
          role
          node { id name { full } image { large } }
          voiceActors(language: JAPANESE) { name { full } }
        }
      }
    }
  }`;

const SHIKI_MANGA_LIST_Q = `
  query ($page: Int, $limit: Int, $search: String, $status: MangaStatusString,
         $order: OrderEnum, $genre: String, $kind: MangaKindString, $score: Int) {
    mangas(page: $page, limit: $limit, search: $search, status: $status,
           order: $order, genre: $genre, kind: $kind, score: $score, censored: true) {
      id
      name
      russian
      kind
      score
      status
      volumes
      chapters
      airedOn { year }
      poster { main2xUrl originalUrl mainUrl }
      genres { id russian }
    }
  }`;

const SHIKI_MANGA_BY_IDS_Q = `
  query ($ids: String, $limit: Int) {
    mangas(ids: $ids, limit: $limit, censored: true) {
      id
      name
      russian
      kind
      score
      status
      volumes
      chapters
      airedOn { year }
      poster { main2xUrl originalUrl mainUrl }
      genres { id russian }
    }
  }`;

const SHIKI_MANGA_DETAIL_Q = `
  query ($ids: String) {
    mangas(ids: $ids, limit: 1) {
      id
      name
      russian
      english
      japanese
      kind
      score
      status
      volumes
      chapters
      airedOn { year month day }
      url
      description
      poster { originalUrl main2xUrl mainUrl }
      genres { id russian }
      publishers { name }
      personRoles { rolesEn person { russian name } }
      related {
        relationKind
        relationText
        manga {
          id
          name
          russian
          kind
          score
          status
          airedOn { year month day }
          poster { originalUrl main2xUrl mainUrl }
        }
        anime {
          id
          name
          russian
          kind
          score
          season
          status
          airedOn { year month day }
          poster { originalUrl main2xUrl mainUrl }
        }
      }
      characterRoles {
        rolesEn
        character { id name russian poster { originalUrl main2xUrl mainUrl } }
      }
    }
  }`;

const SHIKI_REL_FIELDS = `
  id
  related {
    relationKind
    relationText
    manga {
      id
      name
      russian
      kind
      score
      status
      airedOn { year month day }
      poster { originalUrl main2xUrl mainUrl }
    }
    anime {
      id
      name
      russian
      kind
      score
      season
      status
      airedOn { year month day }
      poster { originalUrl main2xUrl mainUrl }
    }
  }`;

const SHIKI_ANIME_REL_Q = `
  query ($ids: String, $limit: Int) {
    animes(ids: $ids, limit: $limit) { ${SHIKI_REL_FIELDS} }
  }`;

const SHIKI_MANGA_REL_Q = `
  query ($ids: String, $limit: Int) {
    mangas(ids: $ids, limit: $limit) { ${SHIKI_REL_FIELDS} }
  }`;

const AL_REL_ONLY_Q = `
  query ($id: Int) {
    Media(id: $id) {
      id
      relations {
        edges {
          relationType
          node {
            id
            type
            countryOfOrigin
            title { romaji english native }
            format
            status
            averageScore
            season
            seasonYear
            startDate { year month day }
            coverImage { extraLarge large }
          }
        }
      }
    }
  }`;

const AL_MANGA_LIST_Q = `
  query ($page: Int, $perPage: Int, $search: String, $status: MediaStatus,
         $sort: [MediaSort], $genre: String, $format: MediaFormat,
         $country: CountryCode, $minScore: Int, $maxScore: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: MANGA, isAdult: false, search: $search, status: $status,
            sort: $sort, genre: $genre, format: $format, countryOfOrigin: $country,
            averageScore_greater: $minScore, averageScore_lesser: $maxScore) {
        id
        idMal
        countryOfOrigin
        title { romaji english native }
        coverImage { extraLarge large }
        averageScore
        chapters
        volumes
        status
        format
        genres
        startDate { year }
      }
    }
  }`;

const AL_MANGA_DETAIL_Q = `
  query ($id: Int, $idMal: Int) {
    Media(id: $id, idMal: $idMal, type: MANGA) {
      id
      idMal
      countryOfOrigin
      title { romaji english native }
      description(asHtml: false)
      coverImage { large extraLarge }
      bannerImage
      averageScore
      chapters
      volumes
      status
      format
      genres
      siteUrl
      startDate { year month day }
      staff(sort: RELEVANCE, perPage: 10) {
        edges { role node { name { full } } }
      }
      relations {
        edges {
          relationType
          node {
            id
            type
            countryOfOrigin
            title { romaji english native }
            format
            status
            averageScore
            season
            seasonYear
            startDate { year month day }
            coverImage { extraLarge large }
          }
        }
      }
      characters(sort: [ROLE, RELEVANCE], perPage: 18) {
        edges {
          role
          node { id name { full } image { large } }
        }
      }
    }
  }`;

const SHIKI_CHAR_Q = `
  query ($ids: String) {
    characters(ids: $ids, limit: 1) {
      id
      name
      russian
      japanese
      description
      url
      poster { originalUrl main2xUrl mainUrl }
    }
  }`;

const AL_CHAR_Q = `
  query ($id: Int) {
    Character(id: $id) {
      id
      name { full native }
      image { large }
      description(asHtml: false)
      siteUrl
    }
  }`;

async function gqlFetch(url, query, variables, signal, attempt = 0) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (res.status === 429 && attempt < 2) {
    await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return gqlFetch(url, query, variables, signal, attempt + 1);
  }
  if (res.status === 429) throw new Error('Слишком много запросов к API. Подождите пару секунд и нажмите «Повторить».');
  if (!res.ok) throw new Error(`Сервер ответил ошибкой (${res.status}).`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json.data;
}

async function kitsuFetch(path, signal, attempt = 0) {
  const res = await fetch(`${KITSU_API}${path}`, {
    headers: { Accept: 'application/vnd.api+json' },
    signal,
  });
  if (res.status === 429 && attempt < 2) {
    await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return kitsuFetch(path, signal, attempt + 1);
  }
  if (res.status === 429) throw new Error('Слишком много запросов к Kitsu API. Подождите пару секунд.');
  if (!res.ok) throw new Error(`Kitsu API ответил ошибкой (${res.status}).`);
  return res.json();
}

const KITSU_STATUS_MAP = {
  current: 'ongoing',
  finished: 'released',
  upcoming: 'anons',
  tba: 'anons',
  unreleased: 'anons',
};

function kitsuGenreMap(included = []) {
  const map = new Map();
  for (const inc of included) {
    if (inc?.type === 'genres' && inc.id && inc.attributes?.name) {
      map.set(String(inc.id), inc.attributes.name);
    }
  }
  return map;
}

function kitsuPoster(img) {
  return img?.original || img?.large || img?.medium || img?.small || PLACEHOLDER_SVG;
}

function normalizeKitsuCard(raw, media = 'anime', gMap = new Map()) {
  const id = String(raw.id);
  const a = raw.attributes || {};
  const isRead = isReadMedia(media);
  const sub = String(a.subtype || '').toLowerCase();
  const detectedMt = isRead
    ? (sub === 'novel' ? 'ranobe' : sub === 'manhwa' ? 'manhwa' : sub === 'manhua' ? 'manhua' : media)
    : 'anime';
  const titleEn = a.titles?.en || a.titles?.en_jp || a.canonicalTitle || 'Untitled';
  const orig = a.titles?.en_jp && a.titles.en_jp !== titleEn ? a.titles.en_jp : (a.titles?.ja_jp || '');
  const stCode = KITSU_STATUS_MAP[a.status] || 'released';
  const score = a.averageRating ? Number((Number(a.averageRating) / 10).toFixed(1)) : null;
  const formatMap = {
    tv: 'ТВ-сериал', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', music: 'Клип',
    manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', oneshot: 'Ваншот', novel: 'Ранобэ', doujin: 'Додзинси',
  };
  const genreIds = (raw.relationships?.genres?.data || []).map(x => String(x.id));
  const genres = genreIds
    .map(gid => gMap.get(gid))
    .filter(Boolean)
    .map(name => ({ id: name, ru: AL_GENRE_RU[name] || name }))
    .slice(0, 4);

  const year = a.startDate ? String(a.startDate).slice(0, 4) : '';
  return {
    key: isRead ? `kitsu-manga:${id}` : `kitsu:${id}`,
    mediaType: detectedMt,
    malId: null,
    shikiId: null,
    alId: null,
    kitsuId: id,
    source: 'kitsu',
    id,
    title: titleEn,
    titleRu: '',
    titleEn,
    origTitle: orig,
    poster: kitsuPoster(a.posterImage, true),
    score,
    format: formatMap[sub] || a.subtype || (isRead ? 'Манга' : 'Аниме'),
    status: stCode,
    statusRu: RU_STATUS[stCode] || a.status || '',
    episodes: isRead ? (a.chapterCount || null) : (a.episodeCount || null),
    episodesAired: null,
    volumes: isRead ? (a.volumeCount || null) : null,
    seasonRu: year,
    nextEpisodeAt: null,
    genres,
  };
}

function normalizeKitsuDetail(raw, included = [], media = 'anime') {
  const gMap = kitsuGenreMap(included);
  const base = normalizeKitsuCard(raw, media, gMap);
  const a = raw.attributes || {};
  const isRead = isReadMedia(base.mediaType);
  const ytId = /^[A-Za-z0-9_-]{6,20}$/.test(String(a.youtubeVideoId || '')) ? String(a.youtubeVideoId) : '';
  const videos = ytId
    ? [{ url: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`, label: 'Официальный трейлер' }]
    : [];
  const altTitles = [a.titles?.en_jp, a.titles?.ja_jp, a.canonicalTitle]
    .filter((t, i, arr) => t && t !== base.title && arr.indexOf(t) === i);
  return {
    ...base,
    posterLarge: kitsuPoster(a.posterImage),
    banner: a.coverImage?.large || a.coverImage?.original || a.coverImage?.small || '',
    altTitles,
    duration: a.episodeLength || null,
    airedRu: a.startDate ? formatDate(a.startDate) : null,
    ratingRu: a.ageRatingGuide || a.ageRating || null,
    studios: [],
    descriptionHtml: formatDescription(a.synopsis || a.description || ''),
    externalUrl: `https://kitsu.app/${isRead ? 'manga' : 'anime'}/${encodeURIComponent(a.slug || base.id)}`,
    externalLabel: 'Открыть на Kitsu ↗',
    videos,
    related: [],
    screenshots: [],
    characters: [],
  };
}

function buildKitsuQuery(params, limit = 20) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const page = Math.max(1, Number(params.page) || 1);
  const q = new URLSearchParams();
  q.set('page[limit]', String(Math.min(20, limit)));
  q.set('page[offset]', String((page - 1) * Math.min(20, limit)));
  q.set('include', 'genres');
  // Sparse fieldsets ускоряют ответ Kitsu в 3–5 раз (убираем лишние огромные описания из списка)
  q.set(
    isRead ? 'fields[manga]' : 'fields[anime]',
    isRead
      ? 'canonicalTitle,titles,averageRating,subtype,status,chapterCount,volumeCount,startDate,posterImage,genres'
      : 'canonicalTitle,titles,averageRating,subtype,status,episodeCount,startDate,posterImage,genres'
  );
  q.set('fields[genres]', 'name');

  if (params.search) {
    q.set('filter[text]', params.search);
  } else {
    if (params.view === 'ongoing') { q.set('filter[status]', 'current'); q.set('sort', '-userCount'); }
    else if (params.view === 'anons') { q.set('filter[status]', 'upcoming'); q.set('sort', '-userCount'); }
    else if (params.view === 'released') { q.set('filter[status]', 'finished'); q.set('sort', '-userCount'); }
    else if (params.view === 'top') { q.set('sort', '-averageRating'); }
    else { q.set('sort', '-userCount'); }
  }
  if (isRead) {
    if (media === 'ranobe') q.set('filter[subtype]', 'novel');
    else if (media === 'manhwa') q.set('filter[subtype]', 'manhwa');
    else if (media === 'manhua') q.set('filter[subtype]', 'manhua');
    else if (params.kind === 'one_shot') q.set('filter[subtype]', 'oneshot');
    else if (params.kind === 'light_novel') q.set('filter[subtype]', 'novel');
    else q.set('filter[subtype]', 'manga');
  } else if (params.kind) {
    const kMap = { tv: 'TV', movie: 'movie', ova: 'OVA', ona: 'ONA', special: 'special' };
    if (kMap[params.kind]) q.set('filter[subtype]', kMap[params.kind]);
  }
  if (params.genre) {
    const list = isRead ? MANGA_GENRES : GENRES;
    const gObj = list.find(g => g.id === params.genre || g.al === params.genre);
    const gName = gObj ? gObj.al : params.genre;
    q.set('filter[genres]', gName);
  }
  if (params.status) {
    const kSt = { ongoing: 'current', released: 'finished', anons: 'upcoming' };
    if (kSt[params.status]) q.set('filter[status]', kSt[params.status]);
  }
  if (!isRead && params.rating) {
    const kRat = { g: 'G', pg: 'PG', pg_13: 'PG', r: 'R', r_plus: 'R18' };
    if (kRat[params.rating]) q.set('filter[ageRating]', kRat[params.rating]);
  }
  if (!isRead && params.season) {
    const ym = params.season.match(/(\d{4})/);
    if (ym) q.set('filter[seasonYear]', ym[1]);
  }
  if (params.minScore) {
    const n = Number(params.minScore);
    if (n >= 1 && n <= 8) q.set('filter[averageRating]', `${n * 10}..${n * 10 + 9}`);
    else if (n >= 9) q.set('filter[averageRating]', '90..100');
  }
  if (!params.search && params.sort && params.sort !== 'default') {
    q.set('sort', params.sort === 'score' ? '-averageRating' : params.sort === 'newest' ? '-startDate' : '-userCount');
  }
  return `/${isRead ? 'manga' : 'anime'}?${q.toString()}`;
}

function normalizeShikiCard(a) {
  const id = String(a.id);
  const titleRu = a.russian || a.name || 'Без названия';
  const titleEn = a.name || a.russian || 'Untitled';
  return {
    key: `mal:${id}`,
    mediaType: 'anime',
    malId: id,
    shikiId: id,
    alId: null,
    source: 'shiki',
    id,
    title: titleRu,
    titleRu,
    titleEn,
    origTitle: a.name && a.russian && a.name !== a.russian ? a.name : '',
    poster: a.poster?.originalUrl || a.poster?.main2xUrl || a.poster?.mainUrl || PLACEHOLDER_SVG,
    score: a.score ? Number(a.score) : null,
    format: RU_FORMAT[a.kind] || a.kind || '',
    status: a.status,
    statusRu: RU_STATUS[a.status] || a.status || '',
    episodes: a.episodes || null,
    episodesAired: a.episodesAired || null,
    seasonRu: formatSeasonStr(a.season),
    nextEpisodeAt: a.nextEpisodeAt || null,
    genres: (a.genres || []).map(g => ({ id: g.id, ru: g.russian })).slice(0, 4),
  };
}

function normalizeShikiMangaCard(m) {
  const id = String(m.id);
  const titleRu = m.russian || m.name || 'Без названия';
  const titleEn = m.name || m.russian || 'Untitled';
  const mediaType = (m.kind === 'light_novel' || m.kind === 'novel') ? 'ranobe' : m.kind === 'manhwa' ? 'manhwa' : m.kind === 'manhua' ? 'manhua' : 'manga';
  return {
    key: `manga:${id}`,
    mediaType,
    malId: id,
    shikiId: id,
    alId: null,
    source: 'shiki',
    id,
    title: titleRu,
    titleRu,
    titleEn,
    origTitle: m.name && m.russian && m.name !== m.russian ? m.name : '',
    poster: m.poster?.originalUrl || m.poster?.main2xUrl || m.poster?.mainUrl || PLACEHOLDER_SVG,
    score: m.score ? Number(m.score) : null,
    format: RU_FORMAT[m.kind] || m.kind || 'Манга',
    status: m.status,
    statusRu: RU_STATUS[m.status] || m.status || '',
    episodes: m.chapters || null,
    episodesAired: null,
    volumes: m.volumes || null,
    seasonRu: m.airedOn?.year ? String(m.airedOn.year) : '',
    nextEpisodeAt: null,
    genres: (m.genres || []).map(g => ({ id: g.id, ru: g.russian })).slice(0, 4),
  };
}

function normalizeAlCard(m) {
  const score = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : null;
  const nextIso = m.nextAiringEpisode?.airingAt
    ? new Date(m.nextAiringEpisode.airingAt * 1000).toISOString()
    : null;
  const malId = m.idMal ? String(m.idMal) : null;
  const alId = String(m.id);
  const titleEn = m.title.english || m.title.romaji || m.title.native || 'Untitled';
  return {
    key: malId ? `mal:${malId}` : `anilist:${alId}`,
    mediaType: 'anime',
    malId,
    shikiId: malId,
    alId,
    source: 'anilist',
    id: alId,
    title: titleEn,
    titleRu: '',
    titleEn,
    origTitle: m.title.romaji && m.title.english && m.title.romaji !== m.title.english ? m.title.romaji : '',
    poster: m.coverImage?.extraLarge || m.coverImage?.large || PLACEHOLDER_SVG,
    score,
    format: RU_FORMAT[m.format] || m.format || '',
    status: m.status,
    statusRu: RU_STATUS[m.status] || m.status || '',
    episodes: m.episodes || null,
    episodesAired: m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : null,
    seasonRu: formatSeasonStr(null, m.season, m.seasonYear),
    nextEpisodeAt: nextIso,
    genres: (m.genres || []).map(g => ({ id: g, ru: AL_GENRE_RU[g] || g })).slice(0, 4),
  };
}

function normalizeAlMangaCard(m) {
  const score = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : null;
  const malId = m.idMal ? String(m.idMal) : null;
  const alId = String(m.id);
  const titleEn = m.title.english || m.title.romaji || m.title.native || 'Untitled';
  const isRanobe = m.format === 'NOVEL';
  const isManhwa = !isRanobe && m.countryOfOrigin === 'KR';
  const isManhua = !isRanobe && (m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW');
  const formatRu = isRanobe ? 'Ранобэ' : isManhwa ? 'Манхва' : isManhua ? 'Маньхуа' : (RU_FORMAT[m.format] || 'Манга');
  return {
    key: malId ? `manga:${malId}` : `al-manga:${alId}`,
    mediaType: isRanobe ? 'ranobe' : isManhwa ? 'manhwa' : isManhua ? 'manhua' : 'manga',
    malId,
    shikiId: malId,
    alId,
    source: 'anilist',
    id: alId,
    title: titleEn,
    titleRu: '',
    titleEn,
    origTitle: m.title.romaji && m.title.english && m.title.romaji !== m.title.english ? m.title.romaji : '',
    poster: m.coverImage?.extraLarge || m.coverImage?.large || PLACEHOLDER_SVG,
    score,
    format: formatRu,
    status: m.status,
    statusRu: RU_STATUS[m.status] || m.status || '',
    episodes: m.chapters || null,
    episodesAired: null,
    volumes: m.volumes || null,
    seasonRu: m.startDate?.year ? String(m.startDate.year) : '',
    nextEpisodeAt: null,
    genres: (m.genres || []).map(g => ({ id: g, ru: AL_GENRE_RU[g] || g })).slice(0, 4),
  };
}

const REL_DENY = new Set(['other', 'character', 'OTHER', 'CHARACTER']);

function isAuthorRole(role, isRead) {
  const x = String(role || '').trim().toLowerCase();
  if (x.startsWith('original creator') || x === 'author' || x === 'original story') return true;
  if (isRead) return x === 'story' || x === 'story & art' || x === 'art' || x.startsWith('story &');
  return false;
}

function extractShikiCreators(personRoles = [], isRead = false) {
  const authors = [];
  const directors = [];
  for (const r of personRoles || []) {
    const name = r?.person?.russian || r?.person?.name;
    if (!name) continue;
    const roles = (r.rolesEn || []).map(x => String(x).toLowerCase());
    if (roles.some(x => isAuthorRole(x, isRead))) {
      if (!authors.includes(name)) authors.push(name);
    }
    if (roles.some(x => x === 'director' || x === 'chief director')) {
      if (!directors.includes(name)) directors.push(name);
    }
  }
  return { authors: authors.slice(0, 3), directors: directors.slice(0, 2) };
}

function extractAlCreators(edges = [], isRead = false) {
  const authors = [];
  const directors = [];
  for (const e of edges || []) {
    const name = e?.node?.name?.full;
    if (!name) continue;
    const role = String(e.role || '').toLowerCase();
    if (isAuthorRole(role, isRead)) {
      if (!authors.includes(name)) authors.push(name);
    }
    if (role === 'director' || role === 'chief director') {
      if (!directors.includes(name)) directors.push(name);
    }
  }
  return { authors: authors.slice(0, 3), directors: directors.slice(0, 2) };
}

const HARD_REJECT_VIDEO_RE = /(amv\b|амв\b|\bmad\b|\bcover\b|кавер|реакц|обзор|пересказ|разбор|нарезк|\bedit\b|эдит|fan[\s_-]*made|фан-?мейд|подкаст|стрим|live\s*reaction|\bopening\b|\bending\b|\bop\s*\d|\bed\s*\d|опенинг|эндинг)/i;
const OFFICIAL_RU_TRAILER_RE = /(anilibria|aniliberty|анилибрия|анилиберти|crunchyroll|кранчиролл|wakanim|ваканим|reanimedia|реанимедия|ruanime|руаниме|\bdeep\b|студийная\s*банда|studioband|кинопоиск|kinopoisk|okko|окко|амедиатека|amediateka)/i;
const UNOFFICIAL_DUB_RE = /(fandub|фандаб|anidub|ании?даб|shiza|шиза|animevost|анимевост|dream\s*cast|дримкаст|sovetromantica|советромантика|animedia|анимедиа|kansai|кансай|jam\s*club|anistar|анистар|fan[\s_-]*sub|фансаб|любительск)/i;

function extractYoutubeId(rawUrl) {
  const u = normalizeUrl(rawUrl);
  if (!u) return '';
  try {
    const parsed = new URL(u);
    const host = parsed.hostname.toLowerCase();
    if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)) return '';
    let id = '';
    if (host.endsWith('youtu.be')) {
      id = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v') || '';
    } else {
      const m = parsed.pathname.match(/^\/(?:embed|shorts|v)\/([A-Za-z0-9_-]{6,20})/);
      if (m) id = m[1];
    }
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

function isOfficialTrailerUrl(rawUrl) {
  return Boolean(extractYoutubeId(rawUrl));
}

function dateSortValue(dateObj, seasonStr = null, seasonObj = null, seasonYear = null) {
  if (dateObj?.year) {
    return Number(dateObj.year) * 10000 + (Number(dateObj.month) || 6) * 100 + (Number(dateObj.day) || 15);
  }
  const sMonth = { winter: 1, spring: 4, summer: 7, fall: 10 };
  if (seasonStr && seasonStr.includes('_')) {
    const [s, y] = seasonStr.split('_');
    if (/^\d{4}$/.test(y)) return Number(y) * 10000 + (sMonth[s] || 6) * 100 + 1;
  }
  if (seasonYear) {
    return Number(seasonYear) * 10000 + (sMonth[String(seasonObj || '').toLowerCase()] || 6) * 100 + 1;
  }
  return 99999999;
}

function mapShikiRelatedList(rawList = []) {
  return (rawList || [])
    .filter(r => !REL_DENY.has(r.relationKind))
    .map(r => {
      if (r.anime?.id) {
        return {
          source: 'shiki',
          mediaType: 'anime',
          id: String(r.anime.id),
          relationKind: r.relationKind,
          relationRu: r.relationText || RU_RELATION[r.relationKind] || 'Связанное',
          title: r.anime.russian || r.anime.name || 'Без названия',
          format: RU_FORMAT[r.anime.kind] || r.anime.kind || 'Аниме',
          score: r.anime.score ? Number(r.anime.score) : null,
          seasonRu: formatSeasonStr(r.anime.season) || (r.anime.airedOn?.year ? `${r.anime.airedOn.year} г.` : ''),
          sortDate: dateSortValue(r.anime.airedOn, r.anime.season),
          poster: r.anime.poster?.originalUrl || r.anime.poster?.main2xUrl || r.anime.poster?.mainUrl || PLACEHOLDER_SVG,
        };
      }
      if (r.manga?.id) {
        const mt = (r.manga.kind === 'light_novel' || r.manga.kind === 'novel') ? 'ranobe'
          : r.manga.kind === 'manhwa' ? 'manhwa'
          : r.manga.kind === 'manhua' ? 'manhua'
          : 'manga';
        return {
          source: 'shiki',
          mediaType: mt,
          id: String(r.manga.id),
          relationKind: r.relationKind,
          relationRu: r.relationText || RU_RELATION[r.relationKind] || 'Связанное',
          title: r.manga.russian || r.manga.name || 'Без названия',
          format: RU_FORMAT[r.manga.kind] || r.manga.kind || 'Манга',
          score: r.manga.score ? Number(r.manga.score) : null,
          seasonRu: r.manga.airedOn?.year ? `${r.manga.airedOn.year} г.` : '',
          sortDate: dateSortValue(r.manga.airedOn),
          poster: r.manga.poster?.originalUrl || r.manga.poster?.main2xUrl || r.manga.poster?.mainUrl || PLACEHOLDER_SVG,
        };
      }
      return null;
    })
    .filter(Boolean)
    .sort((x, y) => x.sortDate - y.sortDate);
}

function mapAlRelatedList(edges = []) {
  return (edges || [])
    .filter(e => e.node?.id && (e.node.type === 'ANIME' || e.node.type === 'MANGA') && !REL_DENY.has(e.relationType))
    .map(e => {
      const isAnime = e.node.type === 'ANIME';
      const isRanobe = !isAnime && e.node.format === 'NOVEL';
      const isManhwa = !isAnime && !isRanobe && e.node.countryOfOrigin === 'KR';
      const isManhua = !isAnime && !isRanobe && (e.node.countryOfOrigin === 'CN' || e.node.countryOfOrigin === 'TW');
      const mt = isAnime ? 'anime' : (isRanobe ? 'ranobe' : isManhwa ? 'manhwa' : isManhua ? 'manhua' : 'manga');
      return {
        source: 'anilist',
        mediaType: mt,
        id: String(e.node.id),
        relationKind: e.relationType,
        relationRu: RU_RELATION[e.relationType] || 'Связанное',
        title: e.node.title?.english || e.node.title?.romaji || e.node.title?.native || 'Без названия',
        format: isRanobe ? 'Ранобэ' : isManhwa ? 'Манхва' : isManhua ? 'Маньхуа' : (RU_FORMAT[e.node.format] || e.node.format || ''),
        score: e.node.averageScore ? Number((e.node.averageScore / 10).toFixed(1)) : null,
        seasonRu: isAnime
          ? (formatSeasonStr(null, e.node.season, e.node.seasonYear) || (e.node.startDate?.year ? `${e.node.startDate.year} г.` : ''))
          : (e.node.startDate?.year ? `${e.node.startDate.year} г.` : ''),
        sortDate: dateSortValue(e.node.startDate, null, e.node.season, e.node.seasonYear),
        poster: e.node.coverImage?.extraLarge || e.node.coverImage?.large || PLACEHOLDER_SVG,
      };
    })
    .sort((x, y) => x.sortDate - y.sortDate);
}

function normalizeShikiDetail(a) {
  const base = normalizeShikiCard(a);
  const seenYt = new Set();
  const videos = (a.videos || [])
    .filter(v => {
      const ytId = extractYoutubeId(v.url);
      if (!ytId || seenYt.has(ytId)) return false;
      const name = String(v.name || '').trim();
      if (HARD_REJECT_VIDEO_RE.test(name)) return false;
      const isOfficialRu = OFFICIAL_RU_TRAILER_RE.test(name);
      if (!isOfficialRu && UNOFFICIAL_DUB_RE.test(name)) return false;
      const allowedKind = v.kind === 'pv' || v.kind === 'character_trailer'
        || (isOfficialRu && /трейлер|trailer|pv|тизер|teaser/i.test(name));
      if (!allowedKind) return false;
      seenYt.add(ytId);
      return true;
    })
    .sort((x, y) => {
      const rank = v => OFFICIAL_RU_TRAILER_RE.test(String(v.name || '')) ? 0 : (v.kind === 'pv' ? 1 : 2);
      return rank(x) - rank(y);
    })
    .slice(0, 3)
    .map(v => {
      const name = String(v.name || '').trim();
      const label = OFFICIAL_RU_TRAILER_RE.test(name)
        ? (/(трейлер|trailer|тизер|pv)/i.test(name) ? name : `Трейлер (${name})`)
        : v.kind === 'pv'
        ? (name ? `Официальный трейлер (${name})` : 'Официальный трейлер')
        : (name || 'Трейлер персонажа');
      return {
        url: normalizeUrl(v.url),
        label,
      };
    });

  const related = mapShikiRelatedList(a.related);

  const chars = (a.characterRoles || [])
    .filter(r => r.character?.id)
    .map(r => ({
      source: 'shiki',
      id: String(r.character.id),
      name: r.character?.russian || r.character?.name || 'Персонаж',
      roleRaw: r.rolesEn?.[0] || 'Supporting',
      roleRu: RU_ROLE[r.rolesEn?.[0]] || 'Второстепенный',
      image: r.character?.poster?.originalUrl || r.character?.poster?.main2xUrl || r.character?.poster?.mainUrl || PLACEHOLDER_SVG,
      cv: '',
    }))
    .sort((x, y) => (x.roleRaw === 'Main' ? 0 : 1) - (y.roleRaw === 'Main' ? 0 : 1));

  return {
    ...base,
    posterLarge: a.poster?.originalUrl || base.poster,
    banner: a.screenshots?.[0]?.originalUrl || a.screenshots?.[0]?.x332Url || '',
    altTitles: [a.name, a.japanese].filter(t => t && t !== base.title),
    duration: a.duration || null,
    airedRu: formatDate(a.airedOn),
    ratingRu: RU_RATING[a.rating] || null,
    studios: (a.studios || []).map(s => s.name),
    ...extractShikiCreators(a.personRoles),
    genres: (a.genres || []).map(g => ({ id: g.id, ru: g.russian })),
    descriptionHtml: formatDescription(a.description),
    externalUrl: normalizeUrl(a.url) || `https://shikimori.io/animes/${encodeURIComponent(a.id)}`,
    externalLabel: 'Открыть на Shikimori ↗',
    videos,
    related,
    screenshots: (a.screenshots || []).slice(0, 8),
    characters: chars,
  };
}

function normalizeShikiMangaDetail(m) {
  const base = normalizeShikiMangaCard(m);
  const related = mapShikiRelatedList(m.related);

  const chars = (m.characterRoles || [])
    .filter(r => r.character?.id)
    .map(r => ({
      source: 'shiki',
      id: String(r.character.id),
      name: r.character?.russian || r.character?.name || 'Персонаж',
      roleRaw: r.rolesEn?.[0] || 'Supporting',
      roleRu: RU_ROLE[r.rolesEn?.[0]] || 'Второстепенный',
      image: r.character?.poster?.originalUrl || r.character?.poster?.main2xUrl || r.character?.poster?.mainUrl || PLACEHOLDER_SVG,
      cv: '',
    }))
    .sort((x, y) => (x.roleRaw === 'Main' ? 0 : 1) - (y.roleRaw === 'Main' ? 0 : 1));

  return {
    ...base,
    posterLarge: m.poster?.originalUrl || base.poster,
    banner: '',
    altTitles: [m.english, m.name, m.japanese].filter((t, i, arr) => t && t !== base.title && arr.indexOf(t) === i),
    duration: null,
    airedRu: formatDate(m.airedOn),
    ratingRu: null,
    studios: (m.publishers || []).map(p => p.name),
    ...extractShikiCreators(m.personRoles, true),
    genres: (m.genres || []).map(g => ({ id: g.id, ru: g.russian })),
    descriptionHtml: formatDescription(m.description),
    externalUrl: normalizeUrl(m.url) || `https://shikimori.io/mangas/${encodeURIComponent(m.id)}`,
    externalLabel: 'Открыть на Shikimori ↗',
    videos: [],
    related,
    screenshots: [],
    characters: chars,
  };
}

function normalizeAlMangaDetail(m) {
  const base = normalizeAlMangaCard(m);
  const related = mapAlRelatedList(m.relations?.edges);

  const chars = (m.characters?.edges || [])
    .filter(e => e.node?.id)
    .map(e => ({
      source: 'anilist',
      id: String(e.node.id),
      name: e.node?.name?.full || 'Персонаж',
      roleRaw: e.role === 'MAIN' ? 'Main' : 'Supporting',
      roleRu: RU_ROLE[e.role] || 'Второстепенный',
      image: e.node?.image?.large || PLACEHOLDER_SVG,
      cv: '',
    }));

  return {
    ...base,
    posterLarge: m.coverImage?.extraLarge || base.poster,
    banner: m.bannerImage || '',
    altTitles: [m.title.romaji, m.title.native].filter(t => t && t !== base.title),
    duration: null,
    airedRu: formatDate(m.startDate),
    ratingRu: null,
    studios: [],
    ...extractAlCreators(m.staff?.edges, true),
    genres: (m.genres || []).map(g => ({ id: g, ru: AL_GENRE_RU[g] || g })),
    descriptionHtml: formatDescription(m.description),
    externalUrl: normalizeUrl(m.siteUrl) || `https://anilist.co/manga/${encodeURIComponent(m.id)}`,
    externalLabel: 'Открыть на AniList ↗',
    videos: [],
    related,
    screenshots: [],
    characters: chars,
  };
}

function normalizeAlDetail(m) {
  const base = normalizeAlCard(m);
  const ytId = m.trailer?.site === 'youtube' && /^[A-Za-z0-9_-]{6,20}$/.test(String(m.trailer.id || '')) ? String(m.trailer.id) : '';
  const videos = ytId
    ? [{ url: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`, label: 'Официальный трейлер' }]
    : [];

  const related = mapAlRelatedList(m.relations?.edges);

  const chars = (m.characters?.edges || [])
    .filter(e => e.node?.id)
    .map(e => ({
      source: 'anilist',
      id: String(e.node.id),
      name: e.node?.name?.full || 'Персонаж',
      roleRaw: e.role === 'MAIN' ? 'Main' : 'Supporting',
      roleRu: RU_ROLE[e.role] || 'Второстепенный',
      image: e.node?.image?.large || PLACEHOLDER_SVG,
      cv: e.voiceActors?.[0]?.name?.full || '',
    }));

  return {
    ...base,
    posterLarge: m.coverImage?.extraLarge || base.poster,
    banner: m.bannerImage || '',
    altTitles: [m.title.romaji, m.title.native].filter(t => t && t !== base.title),
    duration: m.duration || null,
    airedRu: formatDate(m.startDate),
    ratingRu: null,
    studios: (m.studios?.nodes || []).map(s => s.name),
    ...extractAlCreators(m.staff?.edges),
    genres: (m.genres || []).map(g => ({ id: g, ru: AL_GENRE_RU[g] || g })),
    descriptionHtml: formatDescription(m.description),
    externalUrl: normalizeUrl(m.siteUrl) || `https://anilist.co/anime/${encodeURIComponent(m.id)}`,
    externalLabel: 'Открыть на AniList ↗',
    videos,
    related,
    screenshots: [],
    characters: chars,
  };
}

function buildAlVars(params, perPage = PER_PAGE) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const views = getViewsForMedia(media);
  const vars = { page: params.page, perPage };
  if (params.search) {
    vars.search = params.search;
    vars.sort = ['SEARCH_MATCH'];
  } else if (views[params.view]?.al) {
    Object.assign(vars, views[params.view].al);
  }
  if (isRead) {
    if (media === 'ranobe') {
      vars.format = 'NOVEL';
    } else if (media === 'manhwa') {
      vars.country = 'KR';
    } else if (media === 'manhua' || params.kind === 'manhua') {
      vars.country = 'CN';
    } else if (!params.kind || params.kind === 'manga' || params.kind === 'one_shot') {
      vars.country = 'JP';
    }
    if (media !== 'ranobe') {
      if (params.kind === 'one_shot') vars.format = 'ONE_SHOT';
      else if (params.kind === 'light_novel') vars.format = 'NOVEL';
      else if (params.kind === 'manga') vars.format = 'MANGA';
    }
  }
  if (params.genre) {
    const list = isRead ? MANGA_GENRES : GENRES;
    const gObj = list.find(g => g.id === params.genre || g.al === params.genre);
    vars.genre = gObj ? gObj.al : params.genre;
  }
  if (!isRead && params.kind) {
    const mapKind = { tv: 'TV', movie: 'MOVIE', ova: 'OVA', ona: 'ONA', special: 'SPECIAL' };
    if (mapKind[params.kind]) vars.format = mapKind[params.kind];
  }
  if (!isRead && params.season) {
    if (/^\d{4}$/.test(params.season)) {
      vars.seasonYear = Number(params.season);
      delete vars.status;
    } else if (/^[a-z]+_\d{4}$/.test(params.season)) {
      const [s, y] = params.season.split('_');
      vars.season = s.toUpperCase();
      vars.seasonYear = Number(y);
      delete vars.status;
    }
  }
  if (params.status) {
    const alSt = { ongoing: 'RELEASING', released: 'FINISHED', anons: 'NOT_YET_RELEASED' };
    if (alSt[params.status]) vars.status = alSt[params.status];
  }
  if (params.sort !== 'default') {
    vars.sort = params.sort === 'score' ? ['SCORE_DESC']
      : params.sort === 'newest' ? ['START_DATE_DESC']
      : ['POPULARITY_DESC'];
  }
  return vars;
}

function getShikiMangaKind(params) {
  if (params.media === 'ranobe') return 'light_novel,novel';
  if (params.media === 'manhwa') return 'manhwa';
  if (params.media === 'manhua') return 'manhua';
  if (params.kind) return params.kind;
  return 'manga,one_shot,doujin';
}

async function fetchCatalogPageRaw(params, signal) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const views = getViewsForMedia(media);
  const scoreNum = params.minScore ? Number(params.minScore) : 0;

  let result;
  if (params.source === 'shiki') {
    // Точный диапазон по звёздам (1★..8★): находим кандидатов через AniList (idMal)
    // с калиброванным окном оценок и подгружаем русские карточки из Shikimori
    if (scoreNum >= 1 && scoreNum <= 8) {
      const alVars = buildAlVars({ ...params, media }, 50);
      if (scoreNum === 1) {
        alVars.minScore = 1;
        alVars.maxScore = 35;
        alVars.sort = ['SCORE'];
      } else {
        alVars.minScore = Math.max(1, scoreNum * 10 - 16);
        alVars.maxScore = Math.min(100, scoreNum * 10 + 6);
        alVars.sort = scoreNum <= 4 ? ['SCORE'] : ['POPULARITY_DESC'];
      }
      const alData = await gqlFetch(ANILIST_API, isRead ? AL_MANGA_LIST_Q : AL_LIST_Q, alVars, signal);
      const alPage = alData.Page;
      const malIds = [...new Set((alPage.media || []).map(m => m.idMal).filter(Boolean))];
      let items = [];
      if (malIds.length) {
        const sData = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_BY_IDS_Q : SHIKI_BY_IDS_Q, {
          ids: malIds.join(','),
          limit: malIds.length,
        }, signal);
        const rawList = isRead ? (sData.mangas || []) : (sData.animes || []);
        const norm = isRead ? normalizeShikiMangaCard : normalizeShikiCard;
        const byId = new Map(rawList.map(a => [String(a.id), norm(a)]));
        const ordered = malIds.map(id => byId.get(String(id))).filter(Boolean);
        items = ordered.filter(it => {
          if (!it.score) return false;
          const shown = Number(it.score.toFixed(1));
          if (scoreNum === 1) return shown > 0 && shown < 2;
          return shown >= scoreNum && shown < scoreNum + 1;
        });
        if (params.sort === 'score') {
          items.sort((a, b) => (b.score || 0) - (a.score || 0));
        }
      }
      result = { items, hasNext: Boolean(alPage.pageInfo?.hasNextPage) };
    } else {
      const vars = { page: params.page, limit: PER_PAGE };
      if (params.search) {
        vars.search = params.search;
      } else if (views[params.view]?.shiki) {
        Object.assign(vars, views[params.view].shiki);
      }
      if (params.genre) vars.genre = params.genre;
      if (isRead) {
        vars.kind = getShikiMangaKind({ ...params, media });
      } else {
        if (params.kind) vars.kind = params.kind;
        if (params.rating) vars.rating = params.rating;
        if (params.season) {
          vars.season = params.season;
          delete vars.status;
        }
      }
      if (params.status) vars.status = params.status;
      if (scoreNum) vars.score = scoreNum;
      if (params.sort !== 'default') {
        vars.order = params.sort === 'score' ? 'ranked'
          : params.sort === 'newest' ? 'aired_on'
          : 'popularity';
      }
      const data = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_LIST_Q : SHIKI_LIST_Q, vars, signal);
      const items = isRead
        ? (data.mangas || []).map(normalizeShikiMangaCard)
        : (data.animes || []).map(normalizeShikiCard);
      result = { items, hasNext: items.length === PER_PAGE };
    }
  } else if (params.source === 'kitsu') {
    const data = await kitsuFetch(buildKitsuQuery({ ...params, media }), signal);
    const gMap = kitsuGenreMap(data.included || []);
    result = {
      items: (data.data || []).map(x => normalizeKitsuCard(x, media, gMap)),
      hasNext: Boolean(data.links?.next),
    };
  } else {
    const vars = buildAlVars({ ...params, media }, PER_PAGE);
    if (scoreNum) {
      if (scoreNum <= 8) {
        vars.minScore = scoreNum === 1 ? 1 : scoreNum * 10 - 1;
        vars.maxScore = (scoreNum + 1) * 10;
      } else {
        vars.minScore = scoreNum * 10 - 1;
      }
    }
    const data = await gqlFetch(ANILIST_API, isRead ? AL_MANGA_LIST_Q : AL_LIST_Q, vars, signal);
    const page = data.Page;
    result = {
      items: (page.media || []).map(isRead ? normalizeAlMangaCard : normalizeAlCard),
      hasNext: Boolean(page.pageInfo?.hasNextPage),
    };
  }

  return result;
}

export async function fetchCatalogPage(params, signal) {
  const media = params.media || 'anime';
  const cacheKey = JSON.stringify({ ...params, media });
  const hit = cacheGet(listCache, cacheKey);
  if (hit) return hit;

  return runCoalesced(`list:${cacheKey}`, signal, async reqSignal => {
    const rawSearch = String(params.search || '').trim();
    let result;

    if (rawSearch && params.page === 1) {
      const candidates = expandSearchCandidates(rawSearch, params.source);
      const merged = [];
      const seen = new Set();
      let hasNext = false;

      const addUnique = items => {
        for (const it of items) {
          if (seen.has(it.key)) continue;
          seen.add(it.key);
          merged.push(it);
        }
      };

      const primarySettled = await Promise.allSettled(
        candidates.map(q => fetchCatalogPageRaw({ ...params, media, search: q }, reqSignal))
      );
      if (reqSignal?.aborted) throw new DOMException('Aborted', 'AbortError');
      primarySettled.forEach((res, idx) => {
        if (res.status === 'fulfilled' && res.value) {
          addUnique(res.value.items || []);
          if (idx === 0) hasNext = Boolean(res.value.hasNext);
        }
      });

      // Если основной источник ничего не нашёл — пробуем резервный (Shikimori <-> AniList) параллельно
      if (!merged.length && !reqSignal?.aborted) {
        const altSource = params.source === 'shiki' ? 'anilist' : 'shiki';
        const altCands = expandSearchCandidates(rawSearch, altSource).slice(0, 2);
        const altSettled = await Promise.allSettled(
          altCands.map(q => fetchCatalogPageRaw({ ...params, media, source: altSource, search: q }, reqSignal))
        );
        if (reqSignal?.aborted) throw new DOMException('Aborted', 'AbortError');
        for (const res of altSettled) {
          if (res.status === 'fulfilled' && res.value) addUnique(res.value.items || []);
        }
      }

      // Поднимаем наиболее релевантные совпадения вверх при сортировке по умолчанию
      if (params.sort === 'default' && merged.length > 1) {
        merged.sort((a, b) => {
          const sa = fuzzyTitleScore(a, rawSearch);
          const sb = fuzzyTitleScore(b, rawSearch);
          if (sb !== sa) return sb - sa;
          return (b.score || 0) - (a.score || 0);
        });
      }

      result = { items: merged.slice(0, PER_PAGE), hasNext };
    } else {
      const effSearch = rawSearch ? (expandSearchCandidates(rawSearch, params.source)[0] || rawSearch) : '';
      result = await fetchCatalogPageRaw({ ...params, media, search: effSearch }, reqSignal);
    }

    cacheSet(listCache, cacheKey, result);
    return result;
  }, { abortable: true });
}

// Тихий фоновый прогрев резервных источников (AniList / Kitsu), чтобы переключение было мгновенным
const warmedKeys = new Set();
export function prefetchOtherSources(params) {
  const sources = ['shiki', 'anilist', 'kitsu'].filter(s => s !== params.source);
  for (const src of sources) {
    const p = {
      media: params.media || 'anime',
      source: src,
      view: params.view || 'ongoing',
      page: 1,
      search: '',
      genre: '',
      kind: '',
      season: '',
      minScore: '',
      sort: 'default',
    };
    const key = `${p.source}:${p.media}:${p.view}`;
    if (warmedKeys.has(key)) continue;
    warmedKeys.add(key);
    fetchCatalogPage(p).catch(() => {});
  }
}

export async function fetchSchedule(source, signal) {
  const cacheKey = `schedule:${source}`;
  const hit = cacheGet(listCache, cacheKey);
  if (hit) return hit;

  return runCoalesced(`schedule:${cacheKey}`, signal, async () => {
    let items = [];
    if (source === 'shiki') {
      const data = await gqlFetch(SHIKI_API, SHIKI_LIST_Q, {
        page: 1, limit: 50, status: 'ongoing', order: 'popularity',
      });
      items = (data.animes || []).map(normalizeShikiCard);
    } else if (source === 'kitsu') {
      // Kitsu не хранит точные таймстемпы серий — подтягиваем актуальное расписание через AniList
      const data = await gqlFetch(ANILIST_API, AL_LIST_Q, {
        page: 1, perPage: 50, status: 'RELEASING', sort: ['POPULARITY_DESC'],
      });
      items = (data.Page?.media || []).map(normalizeAlCard);
    } else {
      const data = await gqlFetch(ANILIST_API, AL_LIST_Q, {
        page: 1, perPage: 50, status: 'RELEASING', sort: ['POPULARITY_DESC'],
      });
      items = (data.Page?.media || []).map(normalizeAlCard);
    }
    const withTime = items.filter(it => it.nextEpisodeAt && new Date(it.nextEpisodeAt).getTime() > Date.now() - 3600000);
    cacheSet(listCache, cacheKey, withTime);
    return withTime;
  });
}

export async function fetchRandomAnime(params, signal) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const emptyMsg = media === 'ranobe'
    ? 'Не нашлось ранобэ под текущие фильтры. Попробуйте смягчить условия.'
    : media === 'manhwa'
    ? 'Не нашлось манхвы под текущие фильтры. Попробуйте смягчить условия.'
    : media === 'manhua'
    ? 'Не нашлось маньхуа под текущие фильтры. Попробуйте смягчить условия.'
    : media === 'manga'
    ? 'Не нашлось манги под текущие фильтры. Попробуйте смягчить условия.'
    : 'Не нашлось аниме под текущие фильтры. Попробуйте смягчить условия.';

  if (params.source === 'shiki') {
    const vars = { page: 1, limit: 10, order: 'random' };
    if (params.genre) vars.genre = params.genre;
    if (isRead) {
      vars.kind = getShikiMangaKind({ ...params, media });
    } else {
      if (params.kind) vars.kind = params.kind;
      if (params.season) vars.season = params.season;
    }
    vars.score = params.minScore ? Number(params.minScore) : 7;
    const data = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_LIST_Q : SHIKI_LIST_Q, vars, signal);
    const list = isRead
      ? (data.mangas || []).map(normalizeShikiMangaCard)
      : (data.animes || []).map(normalizeShikiCard);
    if (!list.length) throw new Error(emptyMsg);
    return list[Math.floor(Math.random() * list.length)];
  } else if (params.source === 'kitsu') {
    const randomPage = Math.floor(Math.random() * 6) + 1;
    const data = await kitsuFetch(buildKitsuQuery({ ...params, media, page: randomPage, view: 'popular', sort: 'default' }), signal);
    const gMap = kitsuGenreMap(data.included || []);
    const list = (data.data || []).map(x => normalizeKitsuCard(x, media, gMap));
    if (!list.length) throw new Error(emptyMsg);
    return list[Math.floor(Math.random() * list.length)];
  } else {
    const randomPage = Math.floor(Math.random() * 8) + 1;
    const vars = buildAlVars({ ...params, media, page: randomPage, view: 'popular', sort: 'default' }, 20);
    if (params.minScore) vars.minScore = Number(params.minScore) * 10 - 1;
    const data = await gqlFetch(ANILIST_API, isRead ? AL_MANGA_LIST_Q : AL_LIST_Q, vars, signal);
    const list = (data.Page?.media || []).map(isRead ? normalizeAlMangaCard : normalizeAlCard);
    if (!list.length) throw new Error(emptyMsg);
    return list[Math.floor(Math.random() * list.length)];
  }
}

export async function hydrateShikiTitlesByIds(ids, signal, isRead = false) {
  const clean = [...new Set(ids.filter(Boolean).map(String))];
  if (!clean.length) return [];
  const data = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_BY_IDS_Q : SHIKI_BY_IDS_Q, {
    ids: clean.join(','),
    limit: Math.min(50, clean.length),
  }, signal);
  return isRead
    ? (data.mangas || []).map(normalizeShikiMangaCard)
    : (data.animes || []).map(normalizeShikiCard);
}

const CORE_REL_KINDS = new Set(['prequel', 'sequel', 'parent_story', 'full_story', 'adaptation']);
const RELATIVE_REL_KINDS = new Set(['prequel', 'sequel', 'parent_story', 'full_story']);
const AL_CORE_REL_KINDS = new Set(['PREQUEL', 'SEQUEL', 'PARENT', 'SOURCE', 'ADAPTATION']);
const AL_RELATIVE_REL_KINDS = new Set(['PREQUEL', 'SEQUEL', 'PARENT']);

function relItemKey(r) {
  return `${isReadMedia(r?.mediaType) ? 'm' : 'a'}:${r?.id}`;
}

async function expandShikiRelated(detail) {
  const base = Array.isArray(detail?.related) ? detail.related : [];
  if (!base.length) return base;
  const selfIsRead = isReadMedia(detail.mediaType);
  const selfKey = `${selfIsRead ? 'm' : 'a'}:${detail.id}`;
  const byKey = new Map();
  for (const r of base) {
    const k = relItemKey(r);
    if (k !== selfKey && !byKey.has(k)) byKey.set(k, r);
  }
  const visitedAnime = new Set(selfIsRead ? [] : [String(detail.id)]);
  const visitedManga = new Set(selfIsRead ? [String(detail.id)] : []);
  const rankKind = k => (k === 'prequel' || k === 'parent_story' || k === 'full_story' ? 0 : k === 'adaptation' ? 1 : 2);

  try {
    const timeoutSig = AbortSignal.timeout(5000);
    for (let hop = 0; hop < 2; hop++) {
      const candidates = [...byKey.values()]
        .filter(r => CORE_REL_KINDS.has(r.relationKind))
        .sort((a, b) => rankKind(a.relationKind) - rankKind(b.relationKind));
      const animeIds = [];
      const mangaIds = [];
      for (const r of candidates) {
        const isRead = isReadMedia(r.mediaType);
        const idStr = String(r.id);
        if (isRead) {
          if (!visitedManga.has(idStr) && mangaIds.length < 2) {
            visitedManga.add(idStr);
            mangaIds.push(idStr);
          }
        } else if (!visitedAnime.has(idStr) && animeIds.length < 6) {
          visitedAnime.add(idStr);
          animeIds.push(idStr);
        }
      }
      if (!animeIds.length && !mangaIds.length) break;
      const reqs = [];
      if (animeIds.length) {
        reqs.push(gqlFetch(SHIKI_API, SHIKI_ANIME_REL_Q, { ids: animeIds.join(','), limit: animeIds.length }, timeoutSig));
      }
      if (mangaIds.length) {
        reqs.push(gqlFetch(SHIKI_API, SHIKI_MANGA_REL_Q, { ids: mangaIds.join(','), limit: mangaIds.length }, timeoutSig));
      }
      const results = await Promise.allSettled(reqs);
      for (const res of results) {
        if (res.status !== 'fulfilled') continue;
        const rows = [...(res.value?.animes || []), ...(res.value?.mangas || [])];
        for (const row of rows) {
          for (const rel of mapShikiRelatedList(row.related)) {
            const k = relItemKey(rel);
            if (k === selfKey || byKey.has(k)) continue;
            byKey.set(k, RELATIVE_REL_KINDS.has(rel.relationKind) ? { ...rel, relationRu: 'Франшиза' } : rel);
          }
        }
      }
    }
  } catch {}
  return [...byKey.values()].sort((x, y) => x.sortDate - y.sortDate);
}

async function expandAlRelated(detail) {
  const base = Array.isArray(detail?.related) ? detail.related : [];
  if (!base.length) return base;
  const selfIsRead = isReadMedia(detail.mediaType);
  const selfKey = `${selfIsRead ? 'm' : 'a'}:${detail.id}`;
  const byKey = new Map();
  for (const r of base) {
    const k = relItemKey(r);
    if (k !== selfKey && !byKey.has(k)) byKey.set(k, r);
  }
  const parents = base.filter(r => AL_CORE_REL_KINDS.has(r.relationKind)).slice(0, 2);
  if (!parents.length) return [...byKey.values()];
  try {
    const timeoutSig = AbortSignal.timeout(5000);
    const results = await Promise.allSettled(
      parents.map(p => gqlFetch(ANILIST_API, AL_REL_ONLY_Q, { id: Number(p.id) }, timeoutSig))
    );
    for (const res of results) {
      if (res.status !== 'fulfilled' || !res.value?.Media?.relations?.edges) continue;
      for (const rel of mapAlRelatedList(res.value.Media.relations.edges)) {
        const k = relItemKey(rel);
        if (k === selfKey || byKey.has(k)) continue;
        byKey.set(k, AL_RELATIVE_REL_KINDS.has(rel.relationKind) ? { ...rel, relationRu: 'Франшиза' } : rel);
      }
    }
  } catch {}
  return [...byKey.values()].sort((x, y) => x.sortDate - y.sortDate);
}

export async function fetchAnimeDetail(source, id, signal, opts = {}) {
  const mediaType = opts.mediaType || 'anime';
  const isRead = isReadMedia(mediaType);
  const isMalLookup = Boolean(opts.byMalId && source === 'anilist');
  const key = `${source}:${isRead ? 'manga:' : ''}${isMalLookup ? 'mal:' : ''}${id}`;
  const hit = cacheGet(detailCache, key);
  if (hit) return hit;

  return runCoalesced(`detail:${key}`, signal, async () => {
    let detail;
    if (source === 'shiki') {
      const data = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_DETAIL_Q : SHIKI_DETAIL_Q, { ids: String(id) });
      const raw = isRead ? data.mangas?.[0] : data.animes?.[0];
      if (!raw) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
      detail = isRead ? normalizeShikiMangaDetail(raw) : normalizeShikiDetail(raw);
      detail.related = await expandShikiRelated(detail);
    } else if (source === 'kitsu') {
      const ep = isRead ? 'manga' : 'anime';
      const res = await kitsuFetch(`/${ep}/${encodeURIComponent(id)}?include=genres`);
      if (!res?.data) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
      detail = normalizeKitsuDetail(res.data, res.included || [], mediaType);
    } else {
      const vars = isMalLookup ? { idMal: Number(id) } : { id: Number(id) };
      const data = await gqlFetch(ANILIST_API, isRead ? AL_MANGA_DETAIL_Q : AL_DETAIL_Q, vars);
      if (!data.Media) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
      detail = isRead ? normalizeAlMangaDetail(data.Media) : normalizeAlDetail(data.Media);
      detail.related = await expandAlRelated(detail);
    }
    cacheSet(detailCache, key, detail);
    return detail;
  });
}

function exactCatalogTitle(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export async function findExactCatalogTitle(names, year, mediaType, signal) {
  const queries = [...new Set(names.filter(name => typeof name === 'string' && name.trim()))].slice(0, 3);
  const titles = new Set(queries.map(exactCatalogTitle).filter(Boolean));
  const isRead = isReadMedia(mediaType);
  const root = isRead ? 'mangas' : 'animes';
  const shikiQuery = `query($search: String) { ${root}(search: $search, limit: 10, censored: true) { id name russian english airedOn { year } } }`;
  const alQuery = `query($search: String, $type: MediaType) { Page(perPage: 10) { media(search: $search, type: $type, isAdult: false) { id title { romaji english native } startDate { year } } } }`;
  function choose(rows, fields, getYear) {
    const matched = rows.filter(row => fields(row).some(title => titles.has(exactCatalogTitle(title))));
    const dated = year ? matched.filter(row => Number(getYear(row)) === year) : [];
    if (dated.length === 1) return dated[0];
    if (matched.length === 1 && (!year || !getYear(matched[0]) || Number(getYear(matched[0])) === year)) return matched[0];
    return null;
  }
  for (const search of queries) {
    try {
      const data = await gqlFetch(SHIKI_API, shikiQuery, { search }, signal);
      const match = choose(data?.[root] || [], row => [row.name, row.russian, row.english], row => row.airedOn?.year);
      if (match) return { source: 'shiki', id: String(match.id) };
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') throw err;
      break;
    }
  }
  for (const search of queries) {
    try {
      const data = await gqlFetch(ANILIST_API, alQuery, { search, type: isRead ? 'MANGA' : 'ANIME' }, signal);
      const match = choose(data?.Page?.media || [], row => [row.title?.romaji, row.title?.english, row.title?.native], row => row.startDate?.year);
      if (match) return { source: 'anilist', id: String(match.id) };
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') throw err;
      break;
    }
  }
  return null;
}

export async function alternativeChapterTotal(item, signal) {
  const mal = item.malId || item.shikiId;
  if (item.alId || mal) {
    try {
      const detail = await fetchAnimeDetail('anilist', item.alId || mal, signal, { mediaType: item.mediaType, byMalId: !item.alId });
      if (detail.episodes > 0) return detail.episodes;
    } catch { signal?.throwIfAborted(); }
  }
  const names = [item.origTitle, item.titleEn, item.titleRu, item.title].filter(Boolean);
  if (!names.length) return null;
  const result = await kitsuFetch('/manga?' + new URLSearchParams({ 'filter[text]': names[0], 'page[limit]': '15' }), signal);
  const types = { manga: ['manga','oneshot','doujin'], manhua: ['manhua'], manhwa: ['manhwa'], ranobe: ['novel'] };
  const titles = new Set(names.map(exactCatalogTitle));
  const matches = (result.data || []).filter(({ attributes: a }) =>
    types[item.mediaType]?.includes(String(a.subtype).toLowerCase()) &&
    [a.canonicalTitle, ...Object.values(a.titles || {})].some(name => titles.has(exactCatalogTitle(name))));
  return matches.length === 1 ? Number(matches[0].attributes.chapterCount) || null : null;
}

export async function searchCharactersShiki(query, signal) {
  const q = String(query || '').trim();
  if (!q) return [];
  const data = await gqlFetch(SHIKI_API, `
    query ($search: String, $limit: PositiveInt) {
      characters(search: $search, limit: $limit) {
        id
        name
        russian
        poster { main2xUrl mainUrl originalUrl }
      }
    }`, { search: q, limit: 18 }, signal);
  return (data.characters || []).map(c => ({
    key: `shiki:${c.id}`,
    id: String(c.id),
    source: 'shiki',
    name: c.russian || c.name || 'Персонаж',
    image: c.poster?.main2xUrl || c.poster?.mainUrl || c.poster?.originalUrl || PLACEHOLDER_SVG,
  }));
}

export async function fetchCharacterDetail(source, id, signal) {
  const key = `${source}:${id}`;
  const hit = cacheGet(charCache, key);
  if (hit) return hit;

  return runCoalesced(`char:${key}`, signal, async () => {
    let char;
    if (source === 'shiki') {
      const data = await gqlFetch(SHIKI_API, SHIKI_CHAR_Q, { ids: String(id) });
      const raw = data.characters?.[0];
      if (!raw) throw new Error('Персонаж не найден.');
      char = {
        id: String(raw.id),
        source: 'shiki',
        name: raw.russian || raw.name || 'Персонаж',
        altNames: [raw.name, raw.japanese].filter(t => t && t !== (raw.russian || raw.name)),
        image: raw.poster?.originalUrl || raw.poster?.mainUrl || PLACEHOLDER_SVG,
        descriptionHtml: formatDescription(raw.description),
        externalUrl: normalizeUrl(raw.url) || `https://shikimori.io/characters/${encodeURIComponent(raw.id)}`,
        externalLabel: 'Открыть на Shikimori ↗',
      };
    } else if (source === 'kitsu') {
      const data = await kitsuFetch(`/characters/${encodeURIComponent(id)}`);
      const raw = data?.data;
      if (!raw) throw new Error('Персонаж не найден.');
      const a = raw.attributes || {};
      char = {
        id: String(raw.id),
        source: 'kitsu',
        name: a.canonicalName || a.name || 'Персонаж',
        altNames: a.otherNames || [],
        image: a.image?.original || PLACEHOLDER_SVG,
        descriptionHtml: formatDescription(a.description || ''),
        externalUrl: `https://kitsu.app`,
        externalLabel: 'Открыть на Kitsu ↗',
      };
    } else {
      const data = await gqlFetch(ANILIST_API, AL_CHAR_Q, { id: Number(id) });
      const raw = data.Character;
      if (!raw) throw new Error('Персонаж не найден.');
      char = {
        id: String(raw.id),
        source: 'anilist',
        name: raw.name?.full || 'Персонаж',
        altNames: [raw.name?.native].filter(t => t && t !== raw.name?.full),
        image: raw.image?.large || PLACEHOLDER_SVG,
        descriptionHtml: formatDescription(raw.description),
        externalUrl: normalizeUrl(raw.siteUrl) || `https://anilist.co/character/${encodeURIComponent(raw.id)}`,
        externalLabel: 'Открыть на AniList ↗',
      };
    }
    cacheSet(charCache, key, char);
    return char;
  });
}

// --- Импорт публичного списка пользователя с Shikimori по никнейму ---
const SHIKI_RATE_STATUS = {
  watching: 'watching',
  rewatching: 'watching',
  planned: 'planned',
  completed: 'completed',
  on_hold: 'on_hold',
  dropped: 'dropped',
};

export function extractShikiNickname(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return '';
  try {
    if (/^https?:\/\//i.test(s)) {
      const u = new URL(s);
      const seg = u.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '';
      return decodeURIComponent(seg).trim();
    }
  } catch {}
  return s.replace(/^@/, '').replace(/\/.*$/, '').trim();
}

const AL_BANNER_Q = `
query ($idMal: Int, $type: MediaType) {
  Media(idMal: $idMal, type: $type) {
    bannerImage
  }
}`;

export async function fetchHdBannerByMalId(malId, isRead = false, signal) {
  const num = Number(malId);
  if (!num) return '';
  const key = `${isRead ? 'M' : 'A'}:${num}`;
  const hit = cacheGet(bannerCache, key);
  if (hit !== null) return hit;

  return runCoalesced(`banner:${key}`, signal, async () => {
    try {
      const data = await gqlFetch(ANILIST_API, AL_BANNER_Q, {
        idMal: num,
        type: isRead ? 'MANGA' : 'ANIME',
      });
      const url = data?.Media?.bannerImage || '';
      cacheSet(bannerCache, key, url);
      return url;
    } catch {
      return '';
    }
  });
}

export async function fetchShikimoriUserList(rawNick, { includeAnime = true, includeManga = true } = {}, signal, onProgress = () => {}) {
  const nick = extractShikiNickname(rawNick);
  if (!nick) throw new Error('Введите никнейм или ссылку на профиль Shikimori.');

  onProgress(`Ищем профиль «${nick}» на Shikimori…`);
  const userRes = await fetch(`https://shikimori.io/api/users/${encodeURIComponent(nick)}?is_nickname=1`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (userRes.status === 404) throw new Error(`Пользователь «${nick}» не найден на Shikimori.`);
  if (userRes.status === 403) throw new Error('Профиль закрыт настройками приватности на Shikimori.');
  if (!userRes.ok) throw new Error(`Shikimori вернул ошибку (${userRes.status}).`);
  const user = await userRes.json();
  if (!user?.id) throw new Error('Не удалось получить ID профиля Shikimori.');

  const results = [];

  const fetchTarget = async (targetType, isRead) => {
    onProgress(isRead ? 'Загружаем список манги, манхвы и маньхуа…' : 'Загружаем список аниме…');
    const rRes = await fetch(
      `https://shikimori.io/api/v2/user_rates?user_id=${encodeURIComponent(user.id)}&target_type=${targetType}&limit=500`,
      { headers: { Accept: 'application/json' }, signal }
    );
    if (rRes.status === 403) throw new Error('Список пользователя скрыт настройками приватности на Shikimori.');
    if (!rRes.ok) throw new Error(`Не удалось загрузить список ${isRead ? 'манги' : 'аниме'} (${rRes.status}).`);
    const rates = await rRes.json();
    if (!Array.isArray(rates) || !rates.length) return;

    const rateById = new Map();
    const ids = [];
    for (const r of rates) {
      const tid = String(r.target_id || '');
      if (!tid || rateById.has(tid)) continue;
      rateById.set(tid, r);
      ids.push(tid);
    }

    const totalBatches = Math.ceil(ids.length / 50);
    for (let i = 0; i < ids.length; i += 50) {
      const batchNum = Math.floor(i / 50) + 1;
      onProgress(`Подгружаем обложки и названия (${isRead ? 'чтение' : 'аниме'}: часть ${batchNum} из ${totalBatches})…`);
      const chunk = ids.slice(i, i + 50);
      const cards = await hydrateShikiTitlesByIds(chunk, signal, isRead);
      for (const card of cards) {
        const rate = rateById.get(String(card.id));
        if (!rate) continue;
        const listStatus = SHIKI_RATE_STATUS[rate.status] || 'planned';
        const watchedEp = Math.max(0, Number(isRead ? rate.chapters : rate.episodes) || 0);
        const userScore = Math.min(10, Math.max(0, Number(rate.score) || 0));
        results.push({ card, listStatus, watchedEp, userScore });
      }
      if (i + 50 < ids.length) await new Promise(r => setTimeout(r, 220));
    }
  };

  if (includeAnime) await fetchTarget('Anime', false);
  if (includeManga) await fetchTarget('Manga', true);

  return {
    nickname: user.nickname || nick,
    items: results,
  };
}
