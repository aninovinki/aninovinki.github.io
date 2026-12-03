export const SHIKI_API = 'https://shikimori.io/api/graphql';
export const ANILIST_API = 'https://graphql.anilist.co';
export const KITSU_API = 'https://kitsu.io/api/edge';
export const PER_PAGE = 24;
export const CACHE_TTL = 1000 * 60 * 10; // 10 минут

export const PLACEHOLDER_SVG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#1e2436"/><text x="50%" y="50%" fill="#6f7a94" font-family="sans-serif" font-size="14" text-anchor="middle">Нет постера</text></svg>'
);

export const GENRES = [
  { id: '1',   al: 'Action',        ru: 'Экшен' },
  { id: '2',   al: 'Adventure',     ru: 'Приключения' },
  { id: '4',   al: 'Comedy',        ru: 'Комедия' },
  { id: '8',   al: 'Drama',         ru: 'Драма' },
  { id: '10',  al: 'Fantasy',       ru: 'Фэнтези' },
  { id: '24',  al: 'Sci-Fi',        ru: 'Фантастика' },
  { id: '22',  al: 'Romance',       ru: 'Романтика' },
  { id: '36',  al: 'Slice of Life', ru: 'Повседневность' },
  { id: '37',  al: 'Supernatural',  ru: 'Сверхъестественное' },
  { id: '7',   al: 'Mystery',       ru: 'Тайна / Детектив' },
  { id: '117', al: 'Thriller',      ru: 'Триллер' },
  { id: '14',  al: 'Horror',        ru: 'Ужасы' },
  { id: '30',  al: 'Sports',        ru: 'Спорт' },
  { id: '40',  al: 'Psychological', ru: 'Психологическое' },
  { id: '18',  al: 'Mecha',         ru: 'Меха' },
  { id: '19',  al: 'Music',         ru: 'Музыка' },
  { id: '9',   al: 'Ecchi',         ru: 'Этти' },
  { id: '27',  al: 'Action',        ru: 'Сёнен', shikiOnly: true },
  { id: '42',  al: 'Drama',         ru: 'Сэйнэн', shikiOnly: true },
  { id: '25',  al: 'Romance',       ru: 'Сёдзё', shikiOnly: true },
  { id: '130', al: 'Fantasy',       ru: 'Исэкай', shikiOnly: true },
  { id: '23',  al: 'Comedy',        ru: 'Школа', shikiOnly: true },
  { id: '13',  al: 'Drama',         ru: 'Исторический', shikiOnly: true },
  { id: '38',  al: 'Action',        ru: 'Военный', shikiOnly: true },
  { id: '17',  al: 'Action',        ru: 'Боевые искусства', shikiOnly: true },
  { id: '11',  al: 'Action',        ru: 'Игры', shikiOnly: true },
  { id: '29',  al: 'Sci-Fi',        ru: 'Космос', shikiOnly: true },
  { id: '31',  al: 'Action',        ru: 'Суперсила', shikiOnly: true },
  { id: '6',   al: 'Supernatural',  ru: 'Демоны', shikiOnly: true },
  { id: '32',  al: 'Supernatural',  ru: 'Вампиры', shikiOnly: true },
];

export const MANGA_GENRES = [
  { id: '56',  al: 'Action',        ru: 'Экшен' },
  { id: '68',  al: 'Adventure',     ru: 'Приключения' },
  { id: '49',  al: 'Comedy',        ru: 'Комедия' },
  { id: '50',  al: 'Drama',         ru: 'Драма' },
  { id: '57',  al: 'Fantasy',       ru: 'Фэнтези' },
  { id: '53',  al: 'Sci-Fi',        ru: 'Фантастика' },
  { id: '62',  al: 'Romance',       ru: 'Романтика' },
  { id: '54',  al: 'Slice of Life', ru: 'Повседневность' },
  { id: '48',  al: 'Supernatural',  ru: 'Сверхъестественное' },
  { id: '46',  al: 'Mystery',       ru: 'Тайна' },
  { id: '153', al: 'Thriller',      ru: 'Триллер' },
  { id: '80',  al: 'Horror',        ru: 'Ужасы' },
  { id: '76',  al: 'Sports',        ru: 'Спорт' },
  { id: '47',  al: 'Action',        ru: 'Сёнен', shikiOnly: true },
  { id: '52',  al: 'Drama',         ru: 'Сэйнэн', shikiOnly: true },
  { id: '63',  al: 'Romance',       ru: 'Сёдзё', shikiOnly: true },
  { id: '172', al: 'Fantasy',       ru: 'Исэкай', shikiOnly: true },
  { id: '51',  al: 'Ecchi',         ru: 'Этти' },
];

export const AL_GENRE_RU = {
  Action: 'Экшен', Adventure: 'Приключения', Comedy: 'Комедия', Drama: 'Драма',
  Ecchi: 'Этти', Fantasy: 'Фэнтези', Horror: 'Ужасы', 'Mahou Shoujo': 'Махо-сёдзё',
  Mecha: 'Меха', Music: 'Музыка', Mystery: 'Тайна', Psychological: 'Психологическое',
  Romance: 'Романтика', 'Sci-Fi': 'Фантастика', 'Slice of Life': 'Повседневность',
  Sports: 'Спорт', Supernatural: 'Сверхъестественное', Thriller: 'Триллер',
  'Super Power': 'Суперсила', School: 'Школа', Kids: 'Детское', Police: 'Полиция',
  'Martial Arts': 'Боевые искусства', Historical: 'Исторический', Military: 'Военный',
  Demons: 'Демоны', Vampire: 'Вампиры', Game: 'Игры', Space: 'Космос',
  Parody: 'Пародия', Samurai: 'Самураи', Magic: 'Магия', Shounen: 'Сёнен',
  Shoujo: 'Сёдзё', Seinen: 'Сэйнэн', Josei: 'Дзёсэй', Harem: 'Гарем',
  Cars: 'Машины', Dementia: 'Безумие', Isekai: 'Исэкай', 'Science Fiction': 'Фантастика',
};

export const RU_STATUS = {
  ongoing: 'Выходит', released: 'Вышло', anons: 'Анонс', paused: 'Пауза', discontinued: 'Прекращено',
  RELEASING: 'Выходит', FINISHED: 'Вышло', NOT_YET_RELEASED: 'Анонс',
  CANCELLED: 'Отменено', HIATUS: 'Пауза',
};

export const RU_FORMAT = {
  tv: 'ТВ-сериал', tv_13: 'ТВ-сериал', tv_24: 'ТВ-сериал', tv_48: 'ТВ-сериал',
  movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', tv_special: 'ТВ-спешл',
  music: 'Клип', cm: 'Реклама', pv: 'Промо',
  manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', one_shot: 'Ваншот',
  doujin: 'Додзинси', light_novel: 'Ранобэ', novel: 'Новелла',
  TV: 'ТВ-сериал', TV_SHORT: 'Короткий ТВ', MOVIE: 'Фильм',
  SPECIAL: 'Спешл', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Клип',
  MANGA: 'Манга', ONE_SHOT: 'Ваншот', NOVEL: 'Ранобэ',
};

export const RU_RATING = {
  g: '0+ (Для всех)', pg: '6+ (Детям)', pg_13: '12+ (Подросткам)',
  r: '16+ (Насилие/драма)', r_plus: '18+ (Взрослым)', rx: '18+',
};

export const RU_SEASON = { winter: 'Зима', spring: 'Весна', summer: 'Лето', fall: 'Осень' };

export const RU_ROLE = {
  Main: 'Главный герой', Supporting: 'Второстепенный',
  MAIN: 'Главный герой', SUPPORTING: 'Второстепенный', BACKGROUND: 'Массовка',
};

export const RU_RELATION = {
  prequel: 'Предыстория',
  sequel: 'Продолжение',
  side_story: 'Другая история',
  parent_story: 'Основная история',
  summary: 'Краткий пересказ',
  full_story: 'Полная версия',
  spin_off: 'Спин-офф',
  alternative_version: 'Альтернативная версия',
  alternative_setting: 'Альтернативный сеттинг',
  character: 'Общие персонажи',
  other: 'Связанное',
  PREQUEL: 'Предыстория',
  SEQUEL: 'Продолжение',
  SIDE_STORY: 'Другая история',
  PARENT: 'Основная история',
  SUMMARY: 'Краткий пересказ',
  SPIN_OFF: 'Спин-офф',
  ALTERNATIVE: 'Альтернативная версия',
  CHARACTER: 'Общие персонажи',
  OTHER: 'Связанное',
};

// Статусы пользовательских списков просмотра и чтения
export const LIST_STATUSES = [
  { id: 'watching',  label: 'Смотрю',      short: 'Смотрю',    readLabel: 'Читаю',     readShort: 'Читаю' },
  { id: 'planned',   label: 'В планах',    short: 'В планах',  readLabel: 'В планах',  readShort: 'В планах' },
  { id: 'completed', label: 'Просмотрено', short: 'Просмотрено', readLabel: 'Прочитано', readShort: 'Прочитано' },
  { id: 'on_hold',   label: 'Отложено',    short: 'Отложено',  readLabel: 'Отложено',  readShort: 'Отложено' },
  { id: 'dropped',   label: 'Брошено',     short: 'Брошено',   readLabel: 'Брошено',   readShort: 'Брошено' },
];

export const LIST_STATUS_MAP = Object.fromEntries(LIST_STATUSES.map(s => [s.id, s]));

export function getStatusLabel(statusId, isRead = false, short = false) {
  const s = LIST_STATUS_MAP[statusId];
  if (!s) return '';
  if (isRead) return short ? s.readShort : s.readLabel;
  return short ? s.short : s.label;
}

export function getCurrentSeason(d = new Date()) {
  const names = ['winter', 'spring', 'summer', 'fall'];
  const season = names[Math.floor(d.getMonth() / 3)];
  const year = d.getFullYear();
  return { season, year, shiki: `${season}_${year}`, label: `${RU_SEASON[season]} ${year}` };
}

export function buildSeasonOptions() {
  const now = new Date();
  const maxYear = now.getFullYear() + 1;
  const order = ['fall', 'summer', 'spring', 'winter'];
  const opts = [];
  for (let y = maxYear; y >= 2000; y--) {
    opts.push({ value: String(y), label: `Весь ${y} год`, season: '', year: y });
    for (const s of order) {
      opts.push({ value: `${s}_${y}`, label: `${RU_SEASON[s]} ${y}`, season: s, year: y });
    }
  }
  opts.push({ value: '1990_1999', label: '1990-е годы', season: '', year: 1990 });
  opts.push({ value: '1980_1989', label: '1980-е годы', season: '', year: 1980 });
  return opts;
}

export const curSeason = getCurrentSeason();

export const VIEWS = {
  ongoing: {
    label: 'Сейчас выходят',
    sub: 'Актуальные онгоинги с датами выхода новых серий',
    shiki: { status: 'ongoing', order: 'popularity' },
    al: { status: 'RELEASING', sort: ['POPULARITY_DESC'] },
  },
  schedule: {
    label: 'Расписание',
    sub: 'Календарь выхода новых серий по дням недели (ваше местное время)',
  },
  season: {
    label: curSeason.label,
    sub: `Главные релизы сезона «${curSeason.label}»`,
    shiki: { season: curSeason.shiki, order: 'popularity' },
    al: { season: curSeason.season.toUpperCase(), seasonYear: curSeason.year, sort: ['POPULARITY_DESC'] },
  },
  anons: {
    label: 'Анонсы',
    sub: 'Самые ожидаемые предстоящие премьеры',
    shiki: { status: 'anons', order: 'popularity' },
    al: { status: 'NOT_YET_RELEASED', sort: ['POPULARITY_DESC'] },
  },
  top: {
    label: 'Топ рейтинга',
    sub: 'Аниме с самыми высокими оценками зрителей',
    shiki: { order: 'ranked' },
    al: { sort: ['SCORE_DESC'] },
  },
  popular: {
    label: 'Популярное',
    sub: 'Хиты, которые смотрит больше всего зрителей',
    shiki: { order: 'popularity' },
    al: { sort: ['TRENDING_DESC'] },
  },
  foryou: {
    label: 'Для вас',
    sub: 'Персональные рекомендации на основе вашего избранного и списков',
  },
  mylist: {
    label: 'Мои списки',
    sub: 'Личная коллекция, прогресс серий, оценки и облачная синхронизация',
  },
};

export const MANGA_VIEWS = {
  ongoing: {
    label: 'Выходит сейчас',
    sub: 'Онгоинги манги, новые главы которых выходят прямо сейчас',
    shiki: { status: 'ongoing', order: 'popularity' },
    al: { status: 'RELEASING', sort: ['POPULARITY_DESC'] },
  },
  top: {
    label: 'Топ рейтинга',
    sub: 'Манга с самыми высокими оценками читателей',
    shiki: { order: 'ranked' },
    al: { sort: ['SCORE_DESC'] },
  },
  popular: {
    label: 'Популярное',
    sub: 'Самые читаемые и обсуждаемые тайтлы манги',
    shiki: { order: 'popularity' },
    al: { sort: ['TRENDING_DESC'] },
  },
  released: {
    label: 'Завершённые',
    sub: 'Полностью вышедшая манга — можно прочитать от начала до конца',
    shiki: { status: 'released', order: 'popularity' },
    al: { status: 'FINISHED', sort: ['POPULARITY_DESC'] },
  },
  anons: {
    label: 'Анонсы',
    sub: 'Ожидаемые новинки манги',
    shiki: { status: 'anons', order: 'popularity' },
    al: { status: 'NOT_YET_RELEASED', sort: ['POPULARITY_DESC'] },
  },
  foryou: {
    label: 'Для вас',
    sub: 'Персональные рекомендации манги по вашим вкусам',
  },
  mylist: {
    label: 'Мои списки',
    sub: 'Ваша коллекция манги, прогресс глав и оценки',
  },
};

export const MANHWA_VIEWS = {
  ongoing: {
    label: 'Выходит сейчас',
    sub: 'Популярные корейские манхвы, выходящие прямо сейчас',
    shiki: { status: 'ongoing', order: 'popularity' },
    al: { status: 'RELEASING', sort: ['POPULARITY_DESC'] },
  },
  top: {
    label: 'Топ рейтинга',
    sub: 'Лучшая корейская манхва по оценкам читателей',
    shiki: { order: 'ranked' },
    al: { sort: ['SCORE_DESC'] },
  },
  popular: {
    label: 'Популярное',
    sub: 'Главные хиты корейской манхвы и вебтунов',
    shiki: { order: 'popularity' },
    al: { sort: ['TRENDING_DESC'] },
  },
  released: {
    label: 'Завершённые',
    sub: 'Полностью завершённая корейская манхва',
    shiki: { status: 'released', order: 'popularity' },
    al: { status: 'FINISHED', sort: ['POPULARITY_DESC'] },
  },
  anons: {
    label: 'Анонсы',
    sub: 'Предстоящие релизы манхвы',
    shiki: { status: 'anons', order: 'popularity' },
    al: { status: 'NOT_YET_RELEASED', sort: ['POPULARITY_DESC'] },
  },
  foryou: {
    label: 'Для вас',
    sub: 'Персональные рекомендации манхвы по вашим вкусам',
  },
  mylist: {
    label: 'Мои списки',
    sub: 'Ваша коллекция корейской манхвы, прогресс глав и оценки',
  },
};

export const MANHUA_VIEWS = {
  ongoing: {
    label: 'Выходит сейчас',
    sub: 'Популярные китайские маньхуа, выходящие прямо сейчас',
    shiki: { status: 'ongoing', order: 'popularity' },
    al: { status: 'RELEASING', sort: ['POPULARITY_DESC'] },
  },
  top: {
    label: 'Топ рейтинга',
    sub: 'Лучшая китайская маньхуа по оценкам читателей',
    shiki: { order: 'ranked' },
    al: { sort: ['SCORE_DESC'] },
  },
  popular: {
    label: 'Популярное',
    sub: 'Главные хиты китайской маньхуа (культивация, фэнтези, экшен)',
    shiki: { order: 'popularity' },
    al: { sort: ['TRENDING_DESC'] },
  },
  released: {
    label: 'Завершённые',
    sub: 'Полностью завершённая китайская маньхуа',
    shiki: { status: 'released', order: 'popularity' },
    al: { status: 'FINISHED', sort: ['POPULARITY_DESC'] },
  },
  anons: {
    label: 'Анонсы',
    sub: 'Предстоящие релизы маньхуа',
    shiki: { status: 'anons', order: 'popularity' },
    al: { status: 'NOT_YET_RELEASED', sort: ['POPULARITY_DESC'] },
  },
  foryou: {
    label: 'Для вас',
    sub: 'Персональные рекомендации маньхуа по вашим вкусам',
  },
  mylist: {
    label: 'Мои списки',
    sub: 'Ваша коллекция китайской маньхуа, прогресс глав и оценки',
  },
};

export const RANOBE_VIEWS = {
  ongoing: {
    label: 'Выходит сейчас',
    sub: 'Популярные ранобэ и новеллы, выходящие прямо сейчас',
    shiki: { status: 'ongoing', order: 'popularity' },
    al: { status: 'RELEASING', sort: ['POPULARITY_DESC'] },
  },
  top: {
    label: 'Топ рейтинга',
    sub: 'Лучшие ранобэ и новеллы по оценкам читателей',
    shiki: { order: 'ranked' },
    al: { sort: ['SCORE_DESC'] },
  },
  popular: {
    label: 'Популярное',
    sub: 'Главные хиты среди ранобэ и веб-новелл',
    shiki: { order: 'popularity' },
    al: { sort: ['TRENDING_DESC'] },
  },
  released: {
    label: 'Завершённые',
    sub: 'Полностью завершённые ранобэ и новеллы',
    shiki: { status: 'released', order: 'popularity' },
    al: { status: 'FINISHED', sort: ['POPULARITY_DESC'] },
  },
  anons: {
    label: 'Анонсы',
    sub: 'Предстоящие релизы ранобэ',
    shiki: { status: 'anons', order: 'popularity' },
    al: { status: 'NOT_YET_RELEASED', sort: ['POPULARITY_DESC'] },
  },
  foryou: {
    label: 'Для вас',
    sub: 'Персональные рекомендации ранобэ по вашим вкусам',
  },
  mylist: {
    label: 'Мои списки',
    sub: 'Ваша коллекция ранобэ, прогресс чтения и оценки',
  },
};

export function isReadMedia(media) {
  return media === 'manga' || media === 'manhwa' || media === 'manhua' || media === 'ranobe';
}

export function getViewsForMedia(media = 'anime') {
  if (media === 'manga') return MANGA_VIEWS;
  if (media === 'manhwa') return MANHWA_VIEWS;
  if (media === 'manhua') return MANHUA_VIEWS;
  if (media === 'ranobe') return RANOBE_VIEWS;
  return VIEWS;
}

export const MEDIA_SECTIONS = {
  anime:  { id: 'anime',  label: 'Аниме',   sub: 'Аниме',   searchPh: 'Поиск аниме…',   randomTitle: 'Открыть случайное аниме' },
  manga:  { id: 'manga',  label: 'Манга',   sub: 'Манга',   searchPh: 'Поиск манги…',   randomTitle: 'Открыть случайную мангу' },
  manhwa: { id: 'manhwa', label: 'Манхва',  sub: 'Манхва',  searchPh: 'Поиск манхвы…',  randomTitle: 'Открыть случайную манхву' },
  manhua: { id: 'manhua', label: 'Маньхуа', sub: 'Маньхуа', searchPh: 'Поиск маньхуа…', randomTitle: 'Открыть случайную маньхуа' },
  ranobe: { id: 'ranobe', label: 'Ранобэ',  sub: 'Ранобэ',  searchPh: 'Поиск ранобэ…',  randomTitle: 'Открыть случайное ранобэ' },
};
