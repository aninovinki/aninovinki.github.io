import {
  SHIKI_API, ANILIST_API, PER_PAGE, CACHE_TTL, PLACEHOLDER_SVG,
  GENRES, AL_GENRE_RU, RU_STATUS, RU_FORMAT, RU_RATING, RU_ROLE, RU_RELATION, VIEWS,
} from './constants.js?v=16';
import { formatDate, formatDescription, formatSeasonStr, normalizeUrl } from './utils.js?v=16';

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
      poster { mainUrl }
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
      poster { mainUrl originalUrl }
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
          poster { mainUrl }
        }
      }
      characterRoles {
        rolesEn
        character { id name russian poster { mainUrl } }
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
      poster { mainUrl }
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
        coverImage { large }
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

const SHIKI_CHAR_Q = `
  query ($ids: String) {
    characters(ids: $ids, limit: 1) {
      id
      name
      russian
      japanese
      description
      url
      poster { mainUrl originalUrl }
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

function normalizeShikiCard(a) {
  const id = String(a.id);
  const titleRu = a.russian || a.name || 'Без названия';
  const titleEn = a.name || a.russian || 'Untitled';
  return {
    key: `mal:${id}`,
    malId: id,
    shikiId: id,
    alId: null,
    source: 'shiki',
    id,
    title: titleRu,
    titleRu,
    titleEn,
    origTitle: a.name && a.russian && a.name !== a.russian ? a.name : '',
    poster: a.poster?.mainUrl || PLACEHOLDER_SVG,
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
    malId,
    shikiId: malId,
    alId,
    source: 'anilist',
    id: alId,
    title: titleEn,
    titleRu: '',
    titleEn,
    origTitle: m.title.romaji && m.title.english && m.title.romaji !== m.title.english ? m.title.romaji : '',
    poster: m.coverImage?.large || PLACEHOLDER_SVG,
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
      id: String(r.anime.id),
      relationKind: r.relationKind,
      relationRu: r.relationText || RU_RELATION[r.relationKind] || 'Связанное',
      title: r.anime.russian || r.anime.name || 'Без названия',
      format: RU_FORMAT[r.anime.kind] || r.anime.kind || '',
      score: r.anime.score ? Number(r.anime.score) : null,
      seasonRu: formatSeasonStr(r.anime.season),
      poster: r.anime.poster?.mainUrl || PLACEHOLDER_SVG,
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
      image: r.character?.poster?.mainUrl || PLACEHOLDER_SVG,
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
    externalUrl: a.url || `https://shikimori.io/animes/${a.id}`,
    externalLabel: 'Открыть на Shikimori ↗',
    videos,
    related,
    screenshots: (a.screenshots || []).slice(0, 8),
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
    externalUrl: m.siteUrl || `https://anilist.co/anime/${m.id}`,
    externalLabel: 'Открыть на AniList ↗',
    videos,
    related,
    screenshots: [],
    characters: chars,
  };
}

function buildAlVars(params, perPage = PER_PAGE) {
  const vars = { page: params.page, perPage };
  if (params.search) {
    vars.search = params.search;
    vars.sort = ['SEARCH_MATCH'];
  } else if (VIEWS[params.view]?.al) {
    Object.assign(vars, VIEWS[params.view].al);
  }
  if (params.genre) {
    const gObj = GENRES.find(g => g.id === params.genre || g.al === params.genre);
    vars.genre = gObj ? gObj.al : params.genre;
  }
  if (params.kind) {
    const mapKind = { tv: 'TV', movie: 'MOVIE', ova: 'OVA', ona: 'ONA', special: 'SPECIAL' };
    if (mapKind[params.kind]) vars.format = mapKind[params.kind];
  }
  if (params.season && params.season.includes('_')) {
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

export async function fetchCatalogPage(params, signal) {
  const cacheKey = JSON.stringify(params);
  const hit = cacheGet(listCache, cacheKey);
  if (hit) return hit;

  const scoreNum = params.minScore ? Number(params.minScore) : 0;

  let result;
  if (params.source === 'shiki') {
    // Точный диапазон по звёздам (1★..8★): находим кандидатов через AniList (idMal)
    // с калиброванным окном оценок и подгружаем русские карточки из Shikimori
    if (scoreNum >= 1 && scoreNum <= 8) {
      const alVars = buildAlVars(params, 50);
      if (scoreNum === 1) {
        alVars.minScore = 1;
        alVars.maxScore = 35;
        alVars.sort = ['SCORE'];
      } else {
        alVars.minScore = Math.max(1, scoreNum * 10 - 16);
        alVars.maxScore = Math.min(100, scoreNum * 10 + 6);
        alVars.sort = scoreNum <= 4 ? ['SCORE'] : ['POPULARITY_DESC'];
      }
      const alData = await gqlFetch(ANILIST_API, AL_LIST_Q, alVars, signal);
      const alPage = alData.Page;
      const malIds = [...new Set((alPage.media || []).map(m => m.idMal).filter(Boolean))];
      let items = [];
      if (malIds.length) {
        const sData = await gqlFetch(SHIKI_API, SHIKI_BY_IDS_Q, {
          ids: malIds.join(','),
          limit: malIds.length,
        }, signal);
        const byId = new Map((sData.animes || []).map(a => [String(a.id), normalizeShikiCard(a)]));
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
      } else if (VIEWS[params.view]?.shiki) {
        Object.assign(vars, VIEWS[params.view].shiki);
      }
      if (params.genre) vars.genre = params.genre;
      if (params.kind) vars.kind = params.kind;
      if (params.season) {
        vars.season = params.season;
        delete vars.status;
      }
      if (scoreNum) vars.score = scoreNum;
      if (params.sort !== 'default') {
        vars.order = params.sort === 'score' ? 'ranked'
          : params.sort === 'newest' ? 'aired_on'
          : 'popularity';
      }
      const data = await gqlFetch(SHIKI_API, SHIKI_LIST_Q, vars, signal);
      const items = (data.animes || []).map(normalizeShikiCard);
      result = { items, hasNext: items.length === PER_PAGE };
    }
  } else {
    const vars = buildAlVars(params, PER_PAGE);
    if (scoreNum) {
      if (scoreNum <= 8) {
        vars.minScore = scoreNum === 1 ? 1 : scoreNum * 10 - 1;
        vars.maxScore = (scoreNum + 1) * 10;
      } else {
        vars.minScore = scoreNum * 10 - 1;
      }
    }
    const data = await gqlFetch(ANILIST_API, AL_LIST_Q, vars, signal);
    const page = data.Page;
    result = {
      items: (page.media || []).map(normalizeAlCard),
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
  if (params.source === 'shiki') {
    const vars = { page: 1, limit: 10, order: 'random' };
    if (params.genre) vars.genre = params.genre;
    if (params.kind) vars.kind = params.kind;
    if (params.season) vars.season = params.season;
    vars.score = params.minScore ? Number(params.minScore) : 7;
    const data = await gqlFetch(SHIKI_API, SHIKI_LIST_Q, vars, signal);
    const list = (data.animes || []).map(normalizeShikiCard);
    if (!list.length) throw new Error('Не нашлось аниме под текущие фильтры. Попробуйте смягчить условия.');
    return list[Math.floor(Math.random() * list.length)];
  } else {
    const randomPage = Math.floor(Math.random() * 8) + 1;
    const vars = { page: randomPage, perPage: 20, sort: ['POPULARITY_DESC'] };
    if (params.genre) {
      const gObj = GENRES.find(g => g.id === params.genre || g.al === params.genre);
      vars.genre = gObj ? gObj.al : params.genre;
    }
    if (params.kind) {
      const mapKind = { tv: 'TV', movie: 'MOVIE', ova: 'OVA', ona: 'ONA', special: 'SPECIAL' };
      if (mapKind[params.kind]) vars.format = mapKind[params.kind];
    }
    if (params.minScore) vars.minScore = Number(params.minScore) * 10 - 1;
    const data = await gqlFetch(ANILIST_API, AL_LIST_Q, vars, signal);
    const list = (data.Page?.media || []).map(normalizeAlCard);
    if (!list.length) throw new Error('Не нашлось аниме под текущие фильтры.');
    return list[Math.floor(Math.random() * list.length)];
  }
}

export async function hydrateShikiTitlesByIds(ids, signal) {
  const clean = [...new Set(ids.filter(Boolean).map(String))];
  if (!clean.length) return [];
  const data = await gqlFetch(SHIKI_API, SHIKI_BY_IDS_Q, {
    ids: clean.join(','),
    limit: Math.min(50, clean.length),
  }, signal);
  return (data.animes || []).map(normalizeShikiCard);
}

export async function fetchAnimeDetail(source, id, signal, opts = {}) {
  const isMalLookup = Boolean(opts.byMalId && source === 'anilist');
  const key = `${source}:${isMalLookup ? 'mal:' : ''}${id}`;
  const hit = cacheGet(detailCache, key);
  if (hit) return hit;

  let detail;
  if (source === 'shiki') {
    const data = await gqlFetch(SHIKI_API, SHIKI_DETAIL_Q, { ids: String(id) }, signal);
    const raw = data.animes?.[0];
    if (!raw) throw new Error('Аниме не найдено.');
    detail = normalizeShikiDetail(raw);
  } else {
    const vars = isMalLookup ? { idMal: Number(id) } : { id: Number(id) };
    const data = await gqlFetch(ANILIST_API, AL_DETAIL_Q, vars, signal);
    if (!data.Media) throw new Error('Аниме не найдено.');
    detail = normalizeAlDetail(data.Media);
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
      externalUrl: raw.url || `https://shikimori.io/characters/${raw.id}`,
      externalLabel: 'Открыть на Shikimori ↗',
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
      externalUrl: raw.siteUrl || `https://anilist.co/character/${raw.id}`,
      externalLabel: 'Открыть на AniList ↗',
    };
  }
  cacheSet(charCache, key, char);
  return char;
}
