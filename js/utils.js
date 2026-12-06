import { PLACEHOLDER_SVG, RU_SEASON } from './constants.js?v=117';

export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function normalizeUrl(u) {
  if (!u || typeof u !== 'string') return '';
  const value = u.trim();
  const absolute = value.startsWith('//') ? `https:${value}` : value;
  if (!/^https?:\/\//i.test(absolute)) return '';
  try {
    const url = new URL(absolute);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

// Строгая проверка URL изображений (защита от CSS-инъекций и data:image/svg+xml)
export function safeImageUrl(u) {
  if (!u || typeof u !== 'string') return '';
  const s = u.trim();
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  if (/^https?:\/\/[^\s"'()<>\\`]+$/i.test(s)) return s;
  return '';
}

export function safeCssUrl(u) {
  const clean = safeImageUrl(u);
  if (!clean) return '';
  return clean.replace(/['"()\\\r\n]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

export function libCoverUrl(value, full = false) {
  const valid = safeImageUrl(value);
  if (!valid.startsWith('https://')) return '';
  try {
    const url = new URL(valid);
    if (url.hostname !== 'cover.cdnlibs.org' || url.port || url.username || url.password
        || !/^\/uploads\/(?:cover|anime|book)\/[^/]+\/cover\/[^/]+\.(?:jpe?g|png|webp)$/i.test(url.pathname)) return '';
    if (full) url.pathname = url.pathname.replace(/_thumb(\.(?:jpe?g|png|webp))$/i, '$1');
    return url.href;
  } catch {
    return '';
  }
}

export function posterSources(item, full = false) {
  if (isSaekanoPilot(item)) return { src: './assets/posters/saekano-pilot.webp', fallback: '' };
  const poster = safeImageUrl(item?.poster);
  const large = safeImageUrl(item?.posterLarge) || libCoverUrl(poster, true);
  const src = (full ? large || poster : poster || large) || PLACEHOLDER_SVG;
  return { src, fallback: src === large && poster !== large ? poster : '' };
}

export function isSaekanoPilot(item) {
  return item?.key === 'lib:animelib.org:9797' || item?.key === 'mal:29317';
}

export const LIB_SITES = {
  'mangalib.me': { id: 1, label: 'MangaLib', path: 'manga', mediaType: 'manga' },
  'animelib.org': { id: 5, label: 'AnimeLib', path: 'anime', mediaType: 'anime' },
  'ranobelib.me': { id: 3, label: 'RanobeLib', path: 'book', mediaType: 'ranobe' },
};

export function parseLibTitleUrl(value, name = '') {
  if (typeof value !== 'string' || value.length > 500) return null;
  const normalized = normalizeUrl(value);
  if (!normalized) return null;
  const url = new URL(normalized);
  const host = url.hostname.replace(/^www\./, '');
  if (url.protocol !== 'https:' || url.port || !Object.hasOwn(LIB_SITES, host)) return null;
  const site = LIB_SITES[host];
  const match = url.pathname.match(/^\/(?:ru\/)?(manga|anime|book)\/([a-z0-9][a-z0-9_-]{0,179})(?:\/|$)/i);
  if (!match || match[1].toLowerCase() !== site.path) return null;
  const slug = match[2].toLowerCase();
  const readable = slug.replace(/^\d+--/, '').replace(/[-_]+/g, ' ').trim();
  const title = String(name || '').trim().slice(0, 180) || readable.charAt(0).toUpperCase() + readable.slice(1);
  if (!title) return null;
  const canonicalId = slug.match(/^(\d+)--/)?.[1] || slug;
  const key = `lib:${host}:${canonicalId}`;
  return { key, id: key, source: 'lib', mediaType: site.mediaType, title, titleRu: title,
    externalUrl: `https://${host}/ru/${site.path}/${slug}`, externalLabel: site.label, format: site.label };
}

export function canTrackEpisodes(item) {
  if (!item || !item.id || item.source === 'manual') return false;
  const status = String(item.status || '').toLowerCase();
  if (['released', 'finished', 'cancelled', 'canceled'].includes(status)) return false;
  return ['ongoing', 'releasing', 'anons', 'not_yet_released', 'hiatus'].includes(status)
    || !item.episodes || (Number(item.episodesAired) || 0) < Number(item.episodes);
}

// Ранее созданные вручную записи продолжают открываться в списках и общих ссылках.
export function makeManualListCard(name, mediaType = 'anime') {
  const title = typeof name === 'string' ? name.trim().slice(0, 180) : '';
  if (!title) return null;
  const key = `manual:${mediaType}:${title.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')}`;
  return { key, id: key, source: 'manual', mediaType, title, titleRu: title, format: 'Личная запись' };
}

export function episodeNotificationLabel(enabled, item, compact = false) {
  const unit = (item?.mediaType || 'anime') === 'anime' ? 'сериях' : 'главах';
  if (compact) {
    const shortUnit = unit === 'сериях' ? 'Серии' : 'Главы';
    return `${shortUnit}: ${enabled ? 'Вкл' : 'Выкл'}`;
  }
  return enabled ? `Уведомления о ${unit}: Вкл` : `Уведомления о ${unit}: Выкл`;
}

export function tierTextColor(hex) {
  const raw = String(hex || '').trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return '#111827';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum >= 0.62 ? '#111827' : '#ffffff';
}

export function progressCount(value) {
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 ? count : 0;
}

export function progressLimit(item) {
  const total = progressCount(item?.episodes);
  const available = progressCount(item?.episodesAired);
  const status = String(item?.status || '').toLowerCase();
  if (['anons', 'not_yet_released', 'upcoming', 'unreleased'].includes(status)) return null;
  if (total && ['released', 'finished'].includes(status)) return total;
  if (available) return total ? Math.min(total, available) : available;
  if (['ongoing', 'releasing', 'hiatus'].includes(status)) return null;
  return total || null;
}

export function progressLimitLabel(item) {
  const limit = progressLimit(item);
  if (limit === null) return 'число неизвестно';
  return limit === progressCount(item.episodes) ? `всего ${limit}` : `доступно ${limit}`;
}

// Безопасный парсер Shikimori BBCode -> HTML (HTML экранируется заранее!)
export function formatDescription(raw) {
  if (!raw) return '';
  let t = String(raw)
    .replace(/\0/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+>/g, '');
  t = esc(t);
  const links = [];
  t = t
    .replace(/\[(?:character|anime|manga|person|ranobe)=\d+\]([\s\S]*?)\[\/(?:character|anime|manga|person|ranobe)\]/gi, '<strong>$1</strong>')
    .replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, url, txt) => {
      const clean = normalizeUrl(url.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
      if (!clean) return txt;
      const index = links.push(`<a href="${esc(clean)}" target="_blank" rel="noopener noreferrer">`) - 1;
      return `\0${index}\0${txt}</a>`;
    })
    .replace(/\[spoiler(?:=([^\]]*))?\]([\s\S]*?)\[\/spoiler\]/gi, (_, title, body) =>
      `<details class="spoiler"><summary>${title ? title : 'Показать спойлер'}</summary><div>${body.trim()}</div></details>`)
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
    .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[\/?[a-z0-9_=-]+\]/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t.replace(/\0(\d+)\0/g, (_, index) => links[index] || '');
}

export function formatDate(d) {
  if (!d || !d.year) return null;
  const months = ['янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];
  if (d.day && d.month) return `${d.day} ${months[d.month - 1]} ${d.year}`;
  if (d.month) return `${months[d.month - 1]} ${d.year}`;
  return String(d.year);
}

export function formatSeasonStr(seasonStr, seasonObj, yearObj) {
  if (seasonStr && seasonStr.includes('_')) {
    const [s, y] = seasonStr.split('_');
    return `${RU_SEASON[s] || s} ${y}`;
  }
  if (seasonObj && yearObj) {
    const s = seasonObj.toLowerCase();
    return `${RU_SEASON[s] || seasonObj} ${yearObj}`;
  }
  return null;
}

export function formatCountdown(iso) {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return null;
  const mins = Math.floor(diff / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (days > 0) return `Следующая серия через ${days} д. ${hours} ч.`;
  if (hours > 0) return `Следующая серия через ${hours} ч. ${m} мин.`;
  return `Следующая серия через ${Math.max(1, m)} мин.`;
}

export function formatLocalTime(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function formatDayMonth(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

// Индекс дня недели с понедельника: 0=Пн ... 6=Вс
export function weekdayMon(date) {
  return (date.getDay() + 6) % 7;
}

export const WEEKDAYS_RU = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

export function scoreClass(score) {
  if (score >= 8) return 'high';
  if (score >= 6.8) return 'mid';
  return 'low';
}


// --- Умный поиск: раскладка клавиатуры, транслитерация, опечатки, сокращения и релевантность ---
const EN_KEYS = "`qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const RU_KEYS = "ёйцукенгшщзхъфывапролджэячсмитьбю";
const EN_TO_RU_KEY = Object.fromEntries([...EN_KEYS].map((c, i) => [c, RU_KEYS[i]]));
const RU_TO_EN_KEY = Object.fromEntries([...RU_KEYS].map((c, i) => [c, EN_KEYS[i]]));

export function swapKeyboardLayout(str) {
  const s = String(str || '').toLowerCase();
  const hasRu = /[а-яё]/.test(s);
  const hasEn = /[a-z]/.test(s);
  if (hasRu && !hasEn) return [...s].map(c => RU_TO_EN_KEY[c] || c).join('');
  if (hasEn && !hasRu) return [...s].map(c => EN_TO_RU_KEY[c] || c).join('');
  return '';
}

const RU_TRANS_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function ruToLatin(str) {
  return [...String(str || '').toLowerCase()].map(c => RU_TRANS_MAP[c] ?? c).join('');
}

export function latinToRu(str) {
  let s = String(str || '').toLowerCase();
  const pairs = [
    ['shch', 'щ'], ['sch', 'щ'], ['zh', 'ж'], ['ch', 'ч'], ['sh', 'ш'],
    ['yu', 'ю'], ['ya', 'я'], ['yo', 'ё'], ['ts', 'ц'], ['kh', 'х'],
    ['ph', 'ф'], ['th', 'т'], ['oo', 'у'], ['ee', 'и'],
  ];
  for (const [a, b] of pairs) s = s.replaceAll(a, b);
  const single = {
    a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и',
    j: 'дж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р',
    s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'кс', y: 'й', z: 'з',
  };
  return [...s].map(c => single[c] ?? c).join('');
}

export function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function editDistance(a, b, maxDist = 2) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  let prev = Array.from({ length: lb + 1 }, (_, i) => i);
  for (let i = 1; i <= la; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = cur;
  }
  return prev[lb];
}

// Популярные народные названия, сокращения и частые опечатки -> точные названия для API
const SEARCH_ALIASES = [
  [['магичка', 'магическая битва', 'дзюдзюцу', 'jujutsu', 'jjk'], 'Jujutsu Kaisen', 'Магическая битва'],
  [['клинок', 'крд', 'истребитель демонов', 'киметсу', 'kimetsu', 'demon slayer'], 'Kimetsu no Yaiba', 'Клинок, рассекающий демонов'],
  [['атака титанов', 'титаны', 'вторжение гигантов', 'ат', 'aot', 'shingeki', 'attack on titan'], 'Shingeki no Kyojin', 'Атака титанов'],
  [['ванпис', 'ван пис', 'onepiece', 'one piece', 'луффи'], 'One Piece', 'Ван-Пис'],
  [['джоджо', 'жожо', 'джо джо', 'jojo', 'джостар'], 'JoJo no Kimyou na Bouken', 'Невероятное приключение ДжоДжо'],
  [['соло левелинг', 'сололевелинг', 'поднятие уровня', 'соло', 'solo leveling'], 'Solo Leveling', 'Поднятие уровня в одиночку'],
  [['фармацевт', 'аптекарь', 'аптекарша', 'монолог фармацевта', 'маомао', 'kusuriya'], 'Kusuriya no Hitorigoto', 'Монолог фармацевта'],
  [['бензопила', 'человек бензопила', 'чб', 'chainsaw', 'chainsaw man', 'денджи'], 'Chainsaw Man', 'Человек-бензопила'],
  [['фрирен', 'фререн', 'провожающая', 'frieren'], 'Sousou no Frieren', 'Провожающая в последний путь Фрирен'],
  [['наруто', 'наурто', 'naruto'], 'Naruto', 'Наруто'],
  [['боруто', 'boruto'], 'Boruto', 'Боруто'],
  [['блич', 'блыч', 'bleach', 'ичиго'], 'Bleach', 'Блич'],
  [['берсерк', 'берсрек', 'берсер', 'berserk', 'гатс'], 'Berserk', 'Берсерк'],
  [['слизь', 'перерождение в слизь', 'римуру', 'tensura'], 'Tensei shitara Slime Datta Ken', 'О моём перерождении в слизь'],
  [['безработный', 'реинкарнация безработного', 'мушоку', 'mushoku'], 'Mushoku Tensei', 'Реинкарнация безработного'],
  [['токийский гуль', 'гуль', 'канеки', 'tokyo ghoul'], 'Tokyo Ghoul', 'Токийский гуль'],
  [['тетрадь смерти', 'тетрадка', 'death note', 'лайт'], 'Death Note', 'Тетрадь смерти'],
  [['стальной алхимик', 'алхимик', 'fmab', 'fullmetal'], 'Fullmetal Alchemist', 'Стальной алхимик'],
  [['хантер', 'охотник', 'hxh', 'hunter x hunter'], 'Hunter x Hunter', 'Охотник х Охотник'],
  [['мга', 'моя геройская', 'геройская академия', 'mha', 'bnha'], 'Boku no Hero Academia', 'Моя геройская академия'],
  [['сао', 'мастера меча', 'sao', 'sword art'], 'Sword Art Online', 'Мастера меча онлайн'],
  [['ре зеро', 'резеро', 're zero', 'rezero'], 'Re:Zero', 'Re:Zero'],
  [['ванпанчмен', 'ванпанч', 'сайтама', 'opm', 'one punch'], 'One Punch Man', 'Ванпанчмен'],
  [['код гиас', 'код гиасс', 'лелуш', 'code geass'], 'Code Geass', 'Код Гиас'],
  [['семья шпиона', 'шпион', 'аня форджер', 'spy x family'], 'Spy x Family', 'Семья шпиона'],
  [['блю лок', 'синяя тюрьма', 'bluelock', 'blue lock'], 'Blue Lock', 'Синяя тюрьма'],
  [['волейбол', 'хайкью', 'haikyuu', 'haikyu'], 'Haikyuu', 'Волейбол!!'],
  [['дандадан', 'дан да дан', 'dandadan'], 'Dandadan', 'Дандадан'],
  [['оверлорд', 'повелитель', 'айнз', 'overlord'], 'Overlord', 'Повелитель'],
  [['кагуя', 'госпожа кагуя', 'kaguya'], 'Kaguya-sama', 'Госпожа Кагуя'],
  [['доктор стоун', 'стоун', 'сенку', 'dr stone'], 'Dr. Stone', 'Доктор Стоун'],
  [['класс превосходства', 'аянокоджи', 'cote'], 'Youkoso Jitsuryoku', 'Добро пожаловать в класс превосходства'],
  [['токийские мстители', 'мстители', 'tokyo revengers'], 'Tokyo Revengers', 'Токийские мстители'],
  [['евангелион', 'ева', 'evangelion'], 'Evangelion', 'Евангелион'],
  [['врата штейна', 'штейн', 'steins gate'], 'Steins;Gate', 'Врата Штейна'],
  [['винланд', 'сага о винланде', 'торфинн', 'vinland'], 'Vinland Saga', 'Сага о Винланде'],
  [['черный клевер', 'клевер', 'аста', 'black clover'], 'Black Clover', 'Чёрный клевер'],
  [['хвост феи', 'фейри тейл', 'fairy tail'], 'Fairy Tail', 'Хвост Феи'],
  [['всеведущий читатель', 'читатель', 'orv', 'omniscient reader'], 'Omniscient Reader', 'Всеведущий читатель'],
  [['начало после конца', 'tbate', 'beginning after the end'], 'The Beginning After the End', 'Начало после конца'],
  [['повелитель тайн', 'лотм', 'lotm', 'lord of mysteries'], 'Lord of the Mysteries', 'Повелитель тайн'],
];

function matchAlias(normQ, preferRu = true) {
  if (!normQ || normQ.length < 2) return null;
  for (const [keys, enTitle, ruTitle] of SEARCH_ALIASES) {
    for (const k of keys) {
      if (normQ === k) return preferRu ? ruTitle : enTitle;
      if (normQ.length >= 4 && k.length >= 4 && editDistance(normQ, k, normQ.length >= 7 ? 2 : 1) <= (normQ.length >= 7 ? 2 : 1)) {
        return preferRu ? ruTitle : enTitle;
      }
    }
  }
  return null;
}

const STOP_WORDS = new Set(['в', 'на', 'и', 'о', 'по', 'с', 'из', 'к', 'не', 'про', 'мой', 'моя', 'мое', 'моем', 'the', 'of', 'in', 'no', 'to', 'a', 'an']);

export function expandSearchCandidates(rawQuery, source = 'shiki') {
  const clean = String(rawQuery || '').trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const preferRu = source === 'shiki';
  const out = [];
  const seen = new Set();
  const push = q => {
    const v = String(q || '').trim();
    if (!v || v.length < 2) return;
    const key = v.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(v);
  };

  const norm = normalizeSearchText(clean);
  const swapped = swapKeyboardLayout(clean);
  const normSwapped = normalizeSearchText(swapped);

  // 1. Сначала точное совпадение с народными сокращениями/алиасами (или их раскладкой)
  const alias1 = matchAlias(norm, preferRu);
  const alias2 = normSwapped ? matchAlias(normSwapped, preferRu) : null;
  if (alias1) push(alias1);
  if (alias2) push(alias2);

  // 2. Исходный запрос (для AniList/Kitsu при кириллице сначала пробуем транслит/алиас)
  if (!preferRu && /[а-яё]/i.test(clean)) {
    const enAlias = matchAlias(norm, false);
    if (enAlias) push(enAlias);
    push(ruToLatin(clean));
  }
  push(clean);

  // 3. Ошибочная раскладка клавиатуры (например «yfhenj» -> «наруто»)
  if (swapped && swapped !== clean.toLowerCase()) {
    push(swapped);
    if (!preferRu && /[а-яё]/i.test(swapped)) push(ruToLatin(swapped));
  }

  // 4. Транслитерация RU <-> EN
  if (/[а-яё]/i.test(clean)) {
    push(ruToLatin(clean));
  } else if (/[a-z]/i.test(clean)) {
    push(latinToRu(clean));
  }

  // 5. Если введено несколько слов — пробуем самое длинное значимое слово (спасает при ошибке в одном из слов)
  const words = norm.split(' ').filter(w => w.length >= 3 && !STOP_WORDS.has(w));
  if (words.length >= 2) {
    const sortedWords = [...words].sort((a, b) => b.length - a.length);
    push(sortedWords[0]);
    if (sortedWords[1] && sortedWords[1].length >= 4) push(sortedWords[1]);
    if (/[а-яё]/i.test(sortedWords[0])) push(ruToLatin(sortedWords[0]));
  }

  // 6. Корень слова без последних 1–2 букв (спасает при падежах и опечатке в конце слова)
  const mainWord = (words[0] || norm);
  if (mainWord.length >= 5) {
    push(mainWord.slice(0, -1));
    if (mainWord.length >= 7) push(mainWord.slice(0, -2));
  }

  return out.slice(0, 6);
}

export function fuzzyTitleScore(item, rawQuery) {
  const normQ = normalizeSearchText(rawQuery);
  if (!normQ) return 1;
  const swappedQ = normalizeSearchText(swapKeyboardLayout(rawQuery));
  const latQ = /[а-яё]/.test(normQ) ? normalizeSearchText(ruToLatin(normQ)) : '';
  const ruQ = /[a-z]/.test(normQ) ? normalizeSearchText(latinToRu(normQ)) : '';
  const aliasRu = matchAlias(normQ, true) || (swappedQ ? matchAlias(swappedQ, true) : '');
  const aliasEn = matchAlias(normQ, false) || (swappedQ ? matchAlias(swappedQ, false) : '');

  const queries = [normQ, swappedQ, latQ, ruQ, normalizeSearchText(aliasRu), normalizeSearchText(aliasEn)]
    .filter((v, i, a) => v && a.indexOf(v) === i);

  const fields = [item.title, item.titleRu, item.titleEn, item.origTitle]
    .map(normalizeSearchText)
    .filter(Boolean);

  let best = 0;
  for (const q of queries) {
    const qWords = q.split(' ').filter(w => w.length >= 2);
    for (const f of fields) {
      if (f === q) best = Math.max(best, 1000);
      else if (f.startsWith(q)) best = Math.max(best, 860);
      else if (f.includes(q)) best = Math.max(best, 720);

      const fWords = f.split(' ').filter(Boolean);
      if (qWords.length) {
        let matched = 0;
        let wordScore = 0;
        for (const qw of qWords) {
          let wBest = 0;
          for (const fw of fWords) {
            if (fw === qw) { wBest = Math.max(wBest, 120); break; }
            if (fw.startsWith(qw) || (qw.length >= 4 && fw.includes(qw))) {
              wBest = Math.max(wBest, 95);
            } else if (qw.length >= 4 && fw.length >= 4) {
              const maxD = qw.length >= 7 ? 2 : 1;
              const d = editDistance(qw, fw, maxD);
              if (d <= maxD) wBest = Math.max(wBest, 80 - d * 18);
              else if (fw.length > qw.length) {
                const dPref = editDistance(qw, fw.slice(0, qw.length), 1);
                if (dPref <= 1) wBest = Math.max(wBest, 68);
              }
            }
          }
          if (wBest > 0) {
            matched += 1;
            wordScore += wBest;
          }
        }
        if (matched > 0) {
          const ratio = matched / qWords.length;
          best = Math.max(best, Math.round(wordScore * (0.55 + 0.45 * ratio)));
        }
      }
    }
  }
  return best;
}
