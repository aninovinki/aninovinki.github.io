export const SHIKI_API = 'https://shikimori.io/api/graphql';
export const ANILIST_API = 'https://graphql.anilist.co';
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
  { id: '7',   al: 'Mystery',       ru: 'Тайна' },
  { id: '117', al: 'Thriller',      ru: 'Триллер' },
  { id: '14',  al: 'Horror',        ru: 'Ужасы' },
  { id: '30',  al: 'Sports',        ru: 'Спорт' },
  { id: '27',  al: 'Action',        ru: 'Сёнен', shikiOnly: true },
  { id: '42',  al: 'Drama',         ru: 'Сэйнэн', shikiOnly: true },
  { id: '130', al: 'Fantasy',       ru: 'Исэкай', shikiOnly: true },
  { id: '18',  al: 'Mecha',         ru: 'Меха' },
  { id: '19',  al: 'Music',         ru: 'Музыка' },
  { id: '40',  al: 'Psychological', ru: 'Психологическое' },
];

export const AL_GENRE_RU = {
  Action: 'Экшен', Adventure: 'Приключения', Comedy: 'Комедия', Drama: 'Драма',
  Ecchi: 'Этти', Fantasy: 'Фэнтези', Horror: 'Ужасы', 'Mahou Shoujo': 'Махо-сёдзё',
  Mecha: 'Меха', Music: 'Музыка', Mystery: 'Тайна', Psychological: 'Психологическое',
  Romance: 'Романтика', 'Sci-Fi': 'Фантастика', 'Slice of Life': 'Повседневность',
  Sports: 'Спорт', Supernatural: 'Сверхъестественное', Thriller: 'Триллер',
};

export const RU_STATUS = {
  ongoing: 'Выходит', released: 'Вышло', anons: 'Анонс',
  RELEASING: 'Выходит', FINISHED: 'Вышло', NOT_YET_RELEASED: 'Анонс',
  CANCELLED: 'Отменено', HIATUS: 'Пауза',
};

export const RU_FORMAT = {
  tv: 'ТВ-сериал', tv_13: 'ТВ-сериал', tv_24: 'ТВ-сериал', tv_48: 'ТВ-сериал',
  movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', tv_special: 'ТВ-спешл',
  music: 'Клип', cm: 'Реклама', pv: 'Промо',
  TV: 'ТВ-сериал', TV_SHORT: 'Короткий ТВ', MOVIE: 'Фильм',
  SPECIAL: 'Спешл', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Клип',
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

// Статусы пользовательских списков просмотра
export const LIST_STATUSES = [
  { id: 'watching',  label: 'Смотрю',      short: 'Смотрю' },
  { id: 'planned',   label: 'В планах',    short: 'В планах' },
  { id: 'completed', label: 'Просмотрено', short: 'Готово' },
  { id: 'on_hold',   label: 'Отложено',    short: 'Пауза' },
  { id: 'dropped',   label: 'Брошено',     short: 'Брошено' },
];

export const LIST_STATUS_MAP = Object.fromEntries(LIST_STATUSES.map(s => [s.id, s]));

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
    for (const s of order) {
      opts.push({ value: `${s}_${y}`, label: `${RU_SEASON[s]} ${y}`, season: s, year: y });
    }
  }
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
    label: `Сезон: ${curSeason.label}`,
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
  mylist: {
    label: 'Мои списки',
    sub: 'Личная коллекция, прогресс серий, оценки и экспорт/импорт',
  },
};
