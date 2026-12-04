import { LIST_STATUSES, MEDIA_SECTIONS } from './constants.js?v=88';
import { parseLibTitleUrl, safeImageUrl } from './utils.js?v=88';

const HEADERS = ['Название', 'Раздел', 'Статус', 'Прогресс', 'Оценка', 'Серий / глав', 'Избранное', 'Дата', 'Комментарий', 'Ссылка', 'Источник', 'ID', 'MAL ID', 'Shikimori ID', 'AniList ID', 'Обложка'];
const MAX_ROWS = 5000;
let sheetJsPromise;

function loadSheetJs() {
  if (!sheetJsPromise) {
    sheetJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('../assets/sheetjs-0.20.3/xlsx.mini.min.js', import.meta.url);
      script.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('Модуль Excel не загрузился.'));
      script.onerror = () => { script.remove(); reject(new Error('Модуль Excel не загрузился. Повторите попытку.')); };
      document.head.append(script);
    }).catch(error => { sheetJsPromise = null; throw error; });
  }
  return sheetJsPromise;
}

function checkArchive(buffer) {
  const view = new DataView(buffer);
  const error = new Error('Выберите обычный файл Excel в формате .xlsx.');
  if (view.byteLength < 22 || view.getUint32(0, true) !== 0x04034b50) throw error;
  let end = view.byteLength - 22;
  while (end >= Math.max(0, view.byteLength - 65557)) {
    if (view.getUint32(end, true) === 0x06054b50 && end + 22 + view.getUint16(end + 20, true) === view.byteLength) break;
    end--;
  }
  if (end < Math.max(0, view.byteLength - 65557)) throw error;
  const count = view.getUint16(end + 10, true);
  if (count > 2000 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) throw error;
  let offset = view.getUint32(end + 16, true);
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw error;
    expanded += view.getUint32(offset + 24, true);
    if (expanded > 40 * 1024 * 1024) throw new Error('Таблица слишком большая. Разделите её на несколько файлов.');
    offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  if (offset > end) throw error;
}

function clean(value, length = 180) {
  return String(value ?? '').trim().slice(0, length);
}

function numeric(value, max) {
  const number = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(number) ? Math.min(max, Math.max(0, number)) : 0;
}

export function makeManualListCard(name, mediaType = 'anime') {
  const title = clean(name);
  if (!title) return null;
  const key = `manual:${mediaType}:${title.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')}`;
  return { key, id: key, source: 'manual', mediaType, title, titleRu: title, format: 'Из таблицы' };
}

function catalogCard(title, mediaType, row) {
  const source = clean(row('Источник'));
  const id = clean(row('ID'));
  if (!['shiki', 'anilist', 'kitsu'].includes(source) || !/^\d{1,10}$/.test(id)) return null;
  const numberId = name => /^\d{1,10}$/.test(clean(row(name))) ? clean(row(name)) : null;
  const shikiId = numberId('Shikimori ID') || (source === 'shiki' ? id : null);
  const malId = numberId('MAL ID') || shikiId;
  const alId = numberId('AniList ID') || (source === 'anilist' ? id : null);
  const key = mediaType === 'anime' ? (malId ? `mal:${malId}` : `${source}:${id}`)
    : (shikiId ? `manga:${shikiId}` : `${source === 'anilist' ? 'al' : source}-manga:${id}`);
  return { key, id, source, mediaType, title, titleRu: title, malId, shikiId, alId };
}

function getSheetRows(xlsx, sheet) {
  if (!sheet?.['!ref']) return [];
  const range = xlsx.utils.decode_range(sheet['!ref']);
  const fullRange = xlsx.utils.decode_range(sheet['!fullref'] || sheet['!ref']);
  if (fullRange.e.r - fullRange.s.r > MAX_ROWS) throw new Error(`За один раз можно импортировать до ${MAX_ROWS} строк.`);
  const endRow = Math.min(range.e.r, range.s.r + MAX_ROWS);
  const endCol = Math.min(range.e.c, range.s.c + 39);
  const rows = [];
  for (let r = range.s.r; r <= endRow; r++) {
    const row = [];
    for (let c = range.s.c; c <= endCol; c++) {
      const cell = sheet[xlsx.utils.encode_cell({ r, c })];
      row.push(cell && !cell.f && !cell.F ? (cell.t === 'd' ? cell.v.toISOString().slice(0, 10) : cell.v) : '');
    }
    rows.push(row);
  }
  return rows;
}

export async function readListWorkbook(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Файл больше 5 МБ. Разделите таблицу на несколько файлов.');
  const buffer = await file.arrayBuffer();
  checkArchive(buffer);
  const xlsx = await loadSheetJs();
  const book = xlsx.read(buffer, { type: 'array', cellDates: true, cellHTML: false, sheets: 0, sheetRows: MAX_ROWS + 2 });
  const rows = getSheetRows(xlsx, book.Sheets[book.SheetNames[0]]);
  const header = rows.shift()?.map(value => clean(value).toLowerCase()) || [];
  const titleColumn = header.findIndex(value => ['название', 'тайтл', 'аниме', 'title', 'name'].includes(value));
  if (titleColumn === -1) throw new Error('Первая строка должна содержать столбец «Название» или Title.');
  const entries = new Map();
  for (const cells of rows) {
    const title = clean(cells[titleColumn]);
    if (!title) continue;
    const row = label => cells[header.indexOf(label.toLowerCase())];
    const media = clean(row('Раздел')).toLowerCase();
    const mediaType = Object.keys(MEDIA_SECTIONS).find(key => key === media || MEDIA_SECTIONS[key].label.toLowerCase() === media) || 'anime';
    const card = parseLibTitleUrl(clean(row('Ссылка'), 500), title) || catalogCard(title, mediaType, row) || makeManualListCard(title, mediaType);
    const poster = safeImageUrl(clean(row('Обложка'), 500));
    if (poster.startsWith('https://')) card.poster = poster;
    const status = clean(row('Статус')).toLowerCase();
    const selectedStatus = LIST_STATUSES.find(item => [item.id, item.label.toLowerCase(), item.readLabel.toLowerCase()].includes(status));
    const patch = {};
    if (selectedStatus) patch.listStatus = selectedStatus.id;
    if (clean(row('Прогресс'))) patch.watchedEp = Math.trunc(numeric(row('Прогресс'), 99999));
    if (clean(row('Оценка'))) patch.userScore = numeric(row('Оценка'), 10);
    if (clean(row('Серий / глав'))) card.episodes = Math.trunc(numeric(row('Серий / глав'), 99999));
    if (clean(row('Избранное'))) patch.favorite = ['1', 'да', 'yes', 'true'].includes(clean(row('Избранное')).toLowerCase());
    const date = clean(row('Дата'), 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) patch.watchedDate = date;
    const note = clean(row('Комментарий'), 1000);
    entries.set(card.key, { card, patch, note });
  }
  if (!entries.size) throw new Error('В таблице нет тайтлов. Заполните столбец «Название».');
  return [...entries.values()];
}

export async function downloadListWorkbook(items) {
  const xlsx = await loadSheetJs();
  const rows = items.map(item => [item.titleRu || item.title, MEDIA_SECTIONS[item.mediaType]?.label || 'Аниме', item.listStatus,
    item.watchedEp || 0, item.userScore || 0, item.episodes || 0, item.favorite ? 'Да' : 'Нет', item.watchedDate || '',
    item.userNote || '', item.source === 'lib' ? (parseLibTitleUrl(item.externalUrl)?.externalUrl || '') : '', item.source,
    ['lib', 'manual'].includes(item.source) ? '' : String(item.id || ''), item.malId, item.shikiId, item.alId,
    typeof item.poster === 'string' && item.poster.startsWith('https://') ? item.poster : '']);
  const sheet = xlsx.utils.aoa_to_sheet([HEADERS, ...rows]);
  sheet['!cols'] = [38, 15, 16, 12, 10, 15, 12, 14, 42, 42, 14, 14, 14, 15, 14, 42].map(wch => ({ wch }));
  sheet['!autofilter'] = { ref: sheet['!ref'] };
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, sheet, 'Мои списки');
  xlsx.writeFile(book, `aninovinki-${new Date().toISOString().slice(0, 10)}.xlsx`, { compression: true });
}
