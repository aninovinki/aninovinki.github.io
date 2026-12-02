import { RU_SEASON } from './constants.js?v=13';

export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function normalizeUrl(u) {
  if (!u) return '';
  if (u.startsWith('//')) return 'https:' + u;
  return /^https?:\/\//i.test(u) ? u : '';
}

// Безопасный парсер Shikimori BBCode -> HTML (HTML экранируется заранее!)
export function formatDescription(raw) {
  if (!raw) return '';
  let t = String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+>/g, '');
  t = esc(t);
  t = t
    .replace(/\[(?:character|anime|manga|person|ranobe)=\d+\]([\s\S]*?)\[\/(?:character|anime|manga|person|ranobe)\]/gi, '<strong>$1</strong>')
    .replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, url, txt) => {
      const clean = url.replace(/&amp;/g, '&');
      return /^https?:\/\//i.test(clean)
        ? `<a href="${esc(clean)}" target="_blank" rel="noopener noreferrer">${txt}</a>`
        : txt;
    })
    .replace(/\[spoiler(?:=([^\]]*))?\]([\s\S]*?)\[\/spoiler\]/gi, (_, title, body) =>
      `<details class="spoiler"><summary>${title ? esc(title) : 'Показать спойлер'}</summary><div>${body.trim()}</div></details>`)
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
    .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[\/?[a-z0-9_=-]+\]/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t;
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
  if (days > 0) return `Следующая серия через ${days} дн. ${hours} ч.`;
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
  if (score >= 8) return '';
  if (score >= 6.8) return 'mid';
  return 'low';
}
