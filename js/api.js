import {
  SHIKI_API, ANILIST_API, JIKAN_API, PER_PAGE, CACHE_TTL, PLACEHOLDER_SVG,
  GENRES, MANGA_GENRES, AL_GENRE_RU, RU_STATUS, RU_FORMAT, RU_RATING, RU_ROLE, RU_RELATION,
  VIEWS, getViewsForMedia, isReadMedia,
} from './constants.js?v=30';
import { formatDate, formatDescription, formatSeasonStr, normalizeUrl } from './utils.js?v=30';

const listCache = new Map();
const detailCache = new Map();
const charCache = new Map();
export const cardIndex = new Map();

function cacheGet(map, key) {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL) {
    map.delete(key);
    return null;
  }
  return entry.val;
}

function cacheSet(map, key, val) {
  if (map.size > 150) map.delete(map.keys().next().value);
  map.set(key, { val, ts: Date.now() });
}

// --- Лёгкие и детальные GraphQL-запросы ---
const SHIKI_LIST_Q = `
  query ($page: Int, $limit: Int, $search: String, $status: AnimeStatusString,
         $season: SeasonString, $order: OrderEnum, $genre: String,
         $kind: AnimeKindString, $score: Int) {
    animes(page: $page, limit: $limit, search: $search, status: $status,
           season: $season, order: $order, genre: $genre, kind: $kind,
           score: $score, censored: true) {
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
          poster { main2xUrl mainUrl }
        }
      }
      characterRoles {
        rolesEn
        character { id name russian poster { originalUrl main2xUrl mainUrl } }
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
      trailer { id site }
      relations {
        edges {
          relationType
          node {
            id
            type
            title { romaji english native }
            format
            status
            averageScore
            season
            seasonYear
            coverImage { large }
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
          airedOn { year }
          poster { main2xUrl mainUrl }
        }
        anime {
          id
          name
          russian
          kind
          score
          season
          status
          poster { main2xUrl mainUrl }
        }
      }
      characterRoles {
        rolesEn
        character { id name russian poster { originalUrl main2xUrl mainUrl } }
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
            startDate { year }
            coverImage { large }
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

async function jikanFetch(path, signal, attempt = 0) {
  const res = await fetch(`${JIKAN_API}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (res.status === 429 && attempt < 2) {
    await new Promise(r => setTimeout(r, 950 * (attempt + 1)));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return jikanFetch(path, signal, attempt + 1);
  }
  if (res.status === 429) throw new Error('Слишком много запросов к Jikan API. Подождите пару секунд.');
  if (!res.ok) throw new Error(`Jikan API ответил ошибкой (${res.status}).`);
  return res.json();
}

const JIKAN_STATUS_MAP = {
  'Currently Airing': 'ongoing',
  'Finished Airing': 'released',
  'Not yet aired': 'anons',
  'Publishing': 'ongoing',
  'Finished': 'released',
  'On Hiatus': 'paused',
  'Discontinued': 'discontinued',
};

function jikanPoster(images) {
  return images?.webp?.large_image_url || images?.jpg?.large_image_url
    || images?.webp?.image_url || images?.jpg?.image_url || PLACEHOLDER_SVG;
}

function normalizeJikanCard(raw, media = 'anime') {
  const id = String(raw.mal_id);
  const isRead = isReadMedia(media);
  const rawType = String(raw.type || '').toLowerCase();
  const detectedMt = isRead
    ? (rawType === 'manhwa' ? 'manhwa' : rawType === 'manhua' ? 'manhua' : media)
    : 'anime';
  const titleEn = raw.title_english || raw.title || 'Untitled';
  const stCode = JIKAN_STATUS_MAP[raw.status] || 'released';
  const formatMap = {
    tv: 'ТВ-сериал', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл',
    manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', 'one-shot': 'Ваншот', 'light novel': 'Ранобэ', novel: 'Новелла',
  };
  return {
    key: isRead ? `manga:${id}` : `mal:${id}`,
    mediaType: detectedMt,
    malId: id,
    shikiId: id,
    alId: null,
    source: 'jikan',
    id,
    title: titleEn,
    titleRu: '',
    titleEn,
    origTitle: raw.title && raw.title !== titleEn ? raw.title : (raw.title_japanese || ''),
    poster: jikanPoster(raw.images),
    score: raw.score ? Number(raw.score) : null,
    format: formatMap[rawType] || raw.type || (isRead ? 'Манга' : 'Аниме'),
    status: stCode,
    statusRu: RU_STATUS[stCode] || raw.status || '',
    episodes: isRead ? (raw.chapters || null) : (raw.episodes || null),
    episodesAired: null,
    volumes: isRead ? (raw.volumes || null) : null,
    seasonRu: isRead
      ? (raw.published?.prop?.from?.year ? String(raw.published.prop.from.year) : '')
      : formatSeasonStr(null, raw.season, raw.year || raw.aired?.prop?.from?.year),
    nextEpisodeAt: null,
    genres: (raw.genres || []).map(g => ({ id: String(g.mal_id), ru: AL_GENRE_RU[g.name] || g.name })).slice(0, 4),
  };
}

function normalizeJikanDetail(raw, charsRaw = [], media = 'anime') {
  const base = normalizeJikanCard(raw, media);
  const isRead = isReadMedia(base.mediaType);
  const fromDate = isRead ? raw.published?.prop?.from : raw.aired?.prop?.from;
  const videos = raw.trailer?.youtube_id
    ? [{ url: `https://www.youtube.com/watch?v=${encodeURIComponent(raw.trailer.youtube_id)}`, label: 'Смотреть трейлер' }]
    : [];
  const chars = (charsRaw || []).slice(0, 24).map(c => ({
    source: 'jikan',
    id: String(c.character?.mal_id || ''),
    name: c.character?.name || 'Персонаж',
    roleRaw: c.role === 'Main' ? 'Main' : 'Supporting',
    roleRu: c.role === 'Main' ? 'Главный герой' : 'Второстепенный',
    image: jikanPoster(c.character?.images),
    cv: c.voice_actors?.find(v => v.language === 'Japanese')?.person?.name || '',
  })).filter(c => c.id);
  return {
    ...base,
    posterLarge: jikanPoster(raw.images),
    banner: '',
    altTitles: [raw.title, raw.title_japanese].filter((t, i, arr) => t && t !== base.title && arr.indexOf(t) === i),
    duration: null,
    airedRu: fromDate?.year ? formatDate({ year: fromDate.year, month: fromDate.month, day: fromDate.day }) : null,
    ratingRu: raw.rating || null,
    studios: isRead
      ? (raw.serializations || []).map(s => s.name)
      : (raw.studios || []).map(s => s.name),
    descriptionHtml: formatDescription(raw.synopsis || ''),
    externalUrl: normalizeUrl(raw.url) || `https://myanimelist.net/${isRead ? 'manga' : 'anime'}/${encodeURIComponent(raw.mal_id)}`,
    externalLabel: 'Открыть на MyAnimeList ↗',
    videos,
    related: [],
    screenshots: [],
    characters: chars,
  };
}

function buildJikanQuery(params) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const q = new URLSearchParams();
  q.set('page', String(params.page || 1));
  q.set('limit', String(Math.min(25, PER_PAGE)));
  q.set('sfw', 'true');
  if (params.search) {
    q.set('q', params.search);
  } else {
    if (params.view === 'ongoing') { q.set('status', isRead ? 'publishing' : 'airing'); q.set('order_by', 'members'); q.set('sort', 'desc'); }
    else if (params.view === 'anons') { q.set('status', 'upcoming'); q.set('order_by', 'members'); q.set('sort', 'desc'); }
    else if (params.view === 'released') { q.set('status', 'complete'); q.set('order_by', 'members'); q.set('sort', 'desc'); }
    else if (params.view === 'top') { q.set('order_by', 'score'); q.set('sort', 'desc'); }
    else { q.set('order_by', 'members'); q.set('sort', 'desc'); }
  }
  if (isRead) {
    if (media === 'manhwa') q.set('type', 'manhwa');
    else if (media === 'manhua') q.set('type', 'manhua');
    else if (params.kind === 'one_shot') q.set('type', 'oneshot');
    else if (params.kind === 'light_novel') q.set('type', 'lightnovel');
    else q.set('type', 'manga');
  } else if (params.kind) {
    q.set('type', params.kind);
  }
  if (params.genre && /^\d+$/.test(String(params.genre))) {
    q.set('genres', String(params.genre));
  }
  if (params.minScore) {
    const n = Number(params.minScore);
    if (n >= 1 && n <= 8) { q.set('min_score', String(n)); q.set('max_score', String(n + 0.99)); }
    else if (n >= 9) { q.set('min_score', '9'); }
  }
  if (params.sort && params.sort !== 'default') {
    q.set('order_by', params.sort === 'score' ? 'score' : params.sort === 'newest' ? 'start_date' : 'members');
    q.set('sort', 'desc');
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
    poster: a.poster?.main2xUrl || a.poster?.originalUrl || a.poster?.mainUrl || PLACEHOLDER_SVG,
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
  const mediaType = m.kind === 'manhwa' ? 'manhwa' : m.kind === 'manhua' ? 'manhua' : 'manga';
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
    poster: m.poster?.main2xUrl || m.poster?.originalUrl || m.poster?.mainUrl || PLACEHOLDER_SVG,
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
  const isManhwa = m.countryOfOrigin === 'KR';
  const isManhua = m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW';
  const formatRu = isManhwa ? 'Манхва' : isManhua ? 'Маньхуа' : (RU_FORMAT[m.format] || 'Манга');
  return {
    key: malId ? `manga:${malId}` : `al-manga:${alId}`,
    mediaType: isManhwa ? 'manhwa' : isManhua ? 'manhua' : 'manga',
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

function normalizeShikiDetail(a) {
  const base = normalizeShikiCard(a);
  const videos = (a.videos || [])
    .filter(v => normalizeUrl(v.url) && (v.kind === 'pv' || v.kind === 'op' || v.kind === 'character_trailer'))
    .sort((x, y) => {
      const p = k => (k === 'pv' ? 0 : k === 'op' ? 1 : 2);
      return p(x.kind) - p(y.kind);
    })
    .slice(0, 3)
    .map(v => ({
      url: normalizeUrl(v.url),
      label: v.kind === 'pv' ? `Трейлер${v.name ? ` (${v.name})` : ''}` : (v.name || 'Видео'),
    }));

  const relPriority = { prequel: 0, sequel: 1, parent_story: 2, full_story: 3, side_story: 4, spin_off: 5 };
  const related = (a.related || [])
    .filter(r => r.anime && r.anime.id)
    .map(r => ({
      source: 'shiki',
      mediaType: 'anime',
      id: String(r.anime.id),
      relationKind: r.relationKind,
      relationRu: r.relationText || RU_RELATION[r.relationKind] || 'Связанное',
      title: r.anime.russian || r.anime.name || 'Без названия',
      format: RU_FORMAT[r.anime.kind] || r.anime.kind || '',
      score: r.anime.score ? Number(r.anime.score) : null,
      seasonRu: formatSeasonStr(r.anime.season),
      poster: r.anime.poster?.main2xUrl || r.anime.poster?.mainUrl || PLACEHOLDER_SVG,
    }))
    .sort((x, y) => (relPriority[x.relationKind] ?? 9) - (relPriority[y.relationKind] ?? 9));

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
  const relPriority = { prequel: 0, sequel: 1, parent_story: 2, full_story: 3, adaptation: 4, side_story: 5, spin_off: 6 };
  const related = (m.related || [])
    .map(r => {
      if (r.manga?.id) {
        return {
          source: 'shiki',
          mediaType: r.manga.kind === 'manhwa' ? 'manhwa' : r.manga.kind === 'manhua' ? 'manhua' : 'manga',
          id: String(r.manga.id),
          relationKind: r.relationKind,
          relationRu: r.relationText || RU_RELATION[r.relationKind] || 'Связанное',
          title: r.manga.russian || r.manga.name || 'Без названия',
          format: RU_FORMAT[r.manga.kind] || r.manga.kind || 'Манга',
          score: r.manga.score ? Number(r.manga.score) : null,
          seasonRu: r.manga.airedOn?.year ? String(r.manga.airedOn.year) : '',
          poster: r.manga.poster?.main2xUrl || r.manga.poster?.mainUrl || PLACEHOLDER_SVG,
        };
      }
      if (r.anime?.id) {
        return {
          source: 'shiki',
          mediaType: 'anime',
          id: String(r.anime.id),
          relationKind: r.relationKind,
          relationRu: r.relationText || 'Аниме-адаптация',
          title: r.anime.russian || r.anime.name || 'Без названия',
          format: RU_FORMAT[r.anime.kind] || r.anime.kind || 'Аниме',
          score: r.anime.score ? Number(r.anime.score) : null,
          seasonRu: formatSeasonStr(r.anime.season),
          poster: r.anime.poster?.main2xUrl || r.anime.poster?.mainUrl || PLACEHOLDER_SVG,
        };
      }
      return null;
    })
    .filter(Boolean)
    .sort((x, y) => (relPriority[x.relationKind] ?? 9) - (relPriority[y.relationKind] ?? 9));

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
  const relPriority = { PREQUEL: 0, SEQUEL: 1, PARENT: 2, ADAPTATION: 3, SIDE_STORY: 4, SPIN_OFF: 5 };
  const related = (m.relations?.edges || [])
    .filter(e => e.node?.id && (e.node.type === 'MANGA' || e.node.type === 'ANIME'))
    .map(e => {
      const isAnime = e.node.type === 'ANIME';
      const isManhwa = !isAnime && e.node.countryOfOrigin === 'KR';
      const isManhua = !isAnime && (e.node.countryOfOrigin === 'CN' || e.node.countryOfOrigin === 'TW');
      return {
        source: 'anilist',
        mediaType: isAnime ? 'anime' : (isManhwa ? 'manhwa' : isManhua ? 'manhua' : 'manga'),
        id: String(e.node.id),
        relationKind: e.relationType,
        relationRu: e.relationType === 'ADAPTATION' ? 'Аниме-адаптация' : (RU_RELATION[e.relationType] || 'Связанное'),
        title: e.node.title?.english || e.node.title?.romaji || e.node.title?.native || 'Без названия',
        format: isManhwa ? 'Манхва' : isManhua ? 'Маньхуа' : (RU_FORMAT[e.node.format] || e.node.format || ''),
        score: e.node.averageScore ? Number((e.node.averageScore / 10).toFixed(1)) : null,
        seasonRu: isAnime ? formatSeasonStr(null, e.node.season, e.node.seasonYear) : (e.node.startDate?.year ? String(e.node.startDate.year) : ''),
        poster: e.node.coverImage?.large || PLACEHOLDER_SVG,
      };
    })
    .sort((x, y) => (relPriority[x.relationKind] ?? 9) - (relPriority[y.relationKind] ?? 9));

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
  const videos = m.trailer?.site === 'youtube' && m.trailer.id
    ? [{ url: `https://www.youtube.com/watch?v=${encodeURIComponent(m.trailer.id)}`, label: 'Смотреть трейлер' }]
    : [];

  const relPriority = { PREQUEL: 0, SEQUEL: 1, PARENT: 2, SIDE_STORY: 3, SPIN_OFF: 4 };
  const related = (m.relations?.edges || [])
    .filter(e => e.node?.type === 'ANIME')
    .map(e => ({
      source: 'anilist',
      mediaType: 'anime',
      id: String(e.node.id),
      relationKind: e.relationType,
      relationRu: RU_RELATION[e.relationType] || 'Связанное',
      title: e.node.title?.english || e.node.title?.romaji || e.node.title?.native || 'Без названия',
      format: RU_FORMAT[e.node.format] || e.node.format || '',
      score: e.node.averageScore ? Number((e.node.averageScore / 10).toFixed(1)) : null,
      seasonRu: formatSeasonStr(null, e.node.season, e.node.seasonYear),
      poster: e.node.coverImage?.large || PLACEHOLDER_SVG,
    }))
    .sort((x, y) => (relPriority[x.relationKind] ?? 9) - (relPriority[y.relationKind] ?? 9));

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
    if (media === 'manhwa') {
      vars.country = 'KR';
    } else if (media === 'manhua' || params.kind === 'manhua') {
      vars.country = 'CN';
    } else if (!params.kind || params.kind === 'manga' || params.kind === 'one_shot') {
      vars.country = 'JP';
    }
    if (params.kind === 'one_shot') vars.format = 'ONE_SHOT';
    else if (params.kind === 'light_novel') vars.format = 'NOVEL';
    else if (params.kind === 'manga') vars.format = 'MANGA';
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
  if (!isRead && params.season && params.season.includes('_')) {
    const [s, y] = params.season.split('_');
    vars.season = s.toUpperCase();
    vars.seasonYear = Number(y);
    delete vars.status;
  }
  if (params.sort !== 'default') {
    vars.sort = params.sort === 'score' ? ['SCORE_DESC']
      : params.sort === 'newest' ? ['START_DATE_DESC']
      : ['POPULARITY_DESC'];
  }
  return vars;
}

function getShikiMangaKind(params) {
  if (params.media === 'manhwa') return 'manhwa';
  if (params.media === 'manhua') return 'manhua';
  if (params.kind) return params.kind;
  return 'manga,one_shot,doujin';
}

export async function fetchCatalogPage(params, signal) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const views = getViewsForMedia(media);
  const cacheKey = JSON.stringify({ ...params, media });
  const hit = cacheGet(listCache, cacheKey);
  if (hit) return hit;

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
        if (params.season) {
          vars.season = params.season;
          delete vars.status;
        }
      }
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
  } else if (params.source === 'jikan') {
    const data = await jikanFetch(buildJikanQuery({ ...params, media }), signal);
    result = {
      items: (data.data || []).map(x => normalizeJikanCard(x, media)),
      hasNext: Boolean(data.pagination?.has_next_page),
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

  cacheSet(listCache, cacheKey, result);
  return result;
}

export async function fetchSchedule(source, signal) {
  const cacheKey = `schedule:${source}`;
  const hit = cacheGet(listCache, cacheKey);
  if (hit) return hit;

  let items = [];
  if (source === 'shiki') {
    const data = await gqlFetch(SHIKI_API, SHIKI_LIST_Q, {
      page: 1, limit: 50, status: 'ongoing', order: 'popularity',
    }, signal);
    items = (data.animes || []).map(normalizeShikiCard);
  } else if (source === 'jikan') {
    const data = await jikanFetch('/schedules?sfw=true&limit=25', signal);
    items = (data.data || []).map(x => normalizeJikanCard(x, 'anime'));
  } else {
    const data = await gqlFetch(ANILIST_API, AL_LIST_Q, {
      page: 1, perPage: 50, status: 'RELEASING', sort: ['POPULARITY_DESC'],
    }, signal);
    items = (data.Page?.media || []).map(normalizeAlCard);
  }
  const withTime = items.filter(it => it.nextEpisodeAt && new Date(it.nextEpisodeAt).getTime() > Date.now() - 3600000);
  cacheSet(listCache, cacheKey, withTime);
  return withTime;
}

export async function fetchRandomAnime(params, signal) {
  const media = params.media || 'anime';
  const isRead = isReadMedia(media);
  const emptyMsg = media === 'manhwa'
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
  } else if (params.source === 'jikan') {
    const randomPage = Math.floor(Math.random() * 5) + 1;
    const data = await jikanFetch(buildJikanQuery({ ...params, media, page: randomPage, view: 'popular', sort: 'default' }), signal);
    const list = (data.data || []).map(x => normalizeJikanCard(x, media));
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

export async function fetchAnimeDetail(source, id, signal, opts = {}) {
  const mediaType = opts.mediaType || 'anime';
  const isRead = isReadMedia(mediaType);
  const isMalLookup = Boolean(opts.byMalId && source === 'anilist');
  const key = `${source}:${isRead ? 'manga:' : ''}${isMalLookup ? 'mal:' : ''}${id}`;
  const hit = cacheGet(detailCache, key);
  if (hit) return hit;

  let detail;
  if (source === 'shiki') {
    const data = await gqlFetch(SHIKI_API, isRead ? SHIKI_MANGA_DETAIL_Q : SHIKI_DETAIL_Q, { ids: String(id) }, signal);
    const raw = isRead ? data.mangas?.[0] : data.animes?.[0];
    if (!raw) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
    detail = isRead ? normalizeShikiMangaDetail(raw) : normalizeShikiDetail(raw);
  } else if (source === 'jikan') {
    const ep = isRead ? 'manga' : 'anime';
    const [fullRes, charRes] = await Promise.all([
      jikanFetch(`/${ep}/${encodeURIComponent(id)}/full`, signal),
      jikanFetch(`/${ep}/${encodeURIComponent(id)}/characters`, signal).catch(() => ({ data: [] })),
    ]);
    if (!fullRes?.data) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
    detail = normalizeJikanDetail(fullRes.data, charRes?.data || [], mediaType);
  } else {
    const vars = isMalLookup ? { idMal: Number(id) } : { id: Number(id) };
    const data = await gqlFetch(ANILIST_API, isRead ? AL_MANGA_DETAIL_Q : AL_DETAIL_Q, vars, signal);
    if (!data.Media) throw new Error(isRead ? 'Тайтл не найден.' : 'Аниме не найдено.');
    detail = isRead ? normalizeAlMangaDetail(data.Media) : normalizeAlDetail(data.Media);
  }
  cacheSet(detailCache, key, detail);
  return detail;
}

export async function fetchCharacterDetail(source, id, signal) {
  const key = `${source}:${id}`;
  const hit = cacheGet(charCache, key);
  if (hit) return hit;

  let char;
  if (source === 'shiki') {
    const data = await gqlFetch(SHIKI_API, SHIKI_CHAR_Q, { ids: String(id) }, signal);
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
  } else if (source === 'jikan') {
    const data = await jikanFetch(`/characters/${encodeURIComponent(id)}`, signal);
    const raw = data?.data;
    if (!raw) throw new Error('Персонаж не найден.');
    char = {
      id: String(raw.mal_id),
      source: 'jikan',
      name: raw.name || 'Персонаж',
      altNames: [raw.name_kanji].filter(Boolean),
      image: jikanPoster(raw.images),
      descriptionHtml: formatDescription(raw.about || ''),
      externalUrl: normalizeUrl(raw.url) || `https://myanimelist.net/character/${encodeURIComponent(raw.mal_id)}`,
      externalLabel: 'Открыть на MyAnimeList ↗',
    };
  } else {
    const data = await gqlFetch(ANILIST_API, AL_CHAR_Q, { id: Number(id) }, signal);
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
}
