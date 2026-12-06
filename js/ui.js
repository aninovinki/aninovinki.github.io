import {
  PLACEHOLDER_SVG, LIST_STATUSES, LIST_STATUS_MAP, getStatusLabel, isReadMedia,
} from './constants.js?v=117';
import {
  esc, scoreClass, safeImageUrl, safeCssUrl, normalizeUrl, formatCountdown, formatLocalTime, formatDayMonth, canTrackEpisodes, episodeNotificationLabel, posterSources,
  weekdayMon, WEEKDAYS_RU, progressLimit, progressLimitLabel,
} from './utils.js?v=117';
import { getListEntry, getUserNote, getUserDate, isCharSavedForTier, tierCharacterKey, getCustomLists, getEpisodeReviews, getEpisodeReviewStats } from './storage.js?v=117';

function posterAttributes({ src, fallback }) {
  return `src="${esc(src)}" data-image-fallback="poster"${fallback ? ` data-poster-fallback="${esc(fallback)}"` : ''}`;
}

const chapterCacheKey = 'aninovinki_public_chapters_v1';
let chapterCounts = new Map();
try {
  chapterCounts = new Map(JSON.parse(localStorage.getItem(chapterCacheKey) || '[]').filter(
    ([key, row]) => typeof key === 'string' && Number.isSafeInteger(row?.count) && row.count > 0
      && Date.now() - row.at < 86400000));
} catch {}

export function rememberChapterCount(key, count, total = false) {
  if (!key || !Number.isSafeInteger(count) || count <= 0) return;
  chapterCounts.delete(key);
  chapterCounts.set(key, { count, total, at: Date.now() });
  if (chapterCounts.size > 400) chapterCounts.delete(chapterCounts.keys().next().value);
  try { localStorage.setItem(chapterCacheKey, JSON.stringify([...chapterCounts])); } catch {}
}

export function readingChapterBadge(item) {
  const cached = chapterCounts.get(item.key);
  const total = Number(item.episodes) || (cached?.total ? cached.count : 0);
  const available = progressLimit(item) ?? (cached?.total ? null : cached?.count);
  if (available && total && available < total) return `Доступно ${available} из ${total} гл.`;
  if (total) return `Всего ${total} гл.`;
  return available ? `Доступно ${available} гл.` : 'Число глав неизвестно';
}

export function animeEpisodeLabel(item) {
  const total = Number(item.episodes) || 0;
  const aired = Number(item.episodesAired) || 0;
  if (aired && (!total || aired < total) && !['released', 'finished'].includes(String(item.status).toLowerCase())) {
    return total ? `Вышло серий: ${aired} из ${total}` : `Вышло серий: ${aired}`;
  }
  return total || aired ? `Всего серий: ${total || aired}` : 'Число серий неизвестно';
}

export function renderSkeletons(count = 12) {
  return Array.from({ length: count }, () => `
    <li class="skel-card" aria-hidden="true">
      <div class="skel-poster shimmer"></div>
      <div class="skel-body">
        <div class="skel-line shimmer"></div>
        <div class="skel-line short shimmer"></div>
      </div>
    </li>`).join('');
}

export function renderTransferMenu() {
  return `<details class="transfer-menu">
    <summary class="pill-btn">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
      <span>Импорт и экспорт</span>
      <svg class="transfer-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6"></path>
      </svg>
    </summary>
    <div class="transfer-options">
      <button type="button" data-transfer="lib">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
        <span>Импорт из Lib</span>
      </button>
      <button type="button" data-transfer="shiki">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
        <span>Импорт из Shikimori</span>
      </button>
      <button type="button" data-transfer="restore">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="12" y1="18" x2="12" y2="12"></line><polyline points="9 15 12 12 15 15"></polyline></svg>
        <span>Импорт из файла</span>
      </button>
      <button type="button" data-transfer="export">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        <span>Скачать копию в JSON</span>
      </button>
    </div>
  </details>`;
}

export function notificationButton(item, entry) {
  if (!entry) return '';
  const on = entry.notifyEp !== false;
  const full = episodeNotificationLabel(on, item, false);
  const compact = episodeNotificationLabel(on, item, true);
  const bellIcon = on
    ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>'
    : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.73 21a2 2 0 0 1-3.46 0"></path><path d="M18.63 13A17.89 17.89 0 0 1 18 8"></path><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"></path><path d="M18 8a6 6 0 0 0-9.33-5"></path><line x1="2" y1="2" x2="22" y2="22"></line></svg>';
  return `<button type="button" class="mini-pill-btn ep-notify-btn ${on ? 'is-on' : 'is-muted'}" data-card-notify="${esc(item.key)}" aria-pressed="${on}" aria-label="${esc(full)}" title="${esc(full)}">
    ${bellIcon}
    <span>${esc(compact)}</span>
  </button>`;
}

export function cardHTML(item, showListControls = false, activeSource = 'shiki', sharedInfo = null, eager = false, customListId = null) {
  const entry = getListEntry(item.key);
  const cover = posterSources(item, item.source === 'lib');
  const st = entry?.listStatus || '';
  const mediaType = item.mediaType || entry?.mediaType || 'anime';
  const isRead = isReadMedia(mediaType);
  const stLabelFull = st ? getStatusLabel(st, isRead, false) : '';
  const stLabelShort = st ? getStatusLabel(st, isRead, true) : '';

  const displayTitle = showListControls
    ? ((activeSource === 'anilist' || activeSource === 'kitsu')
      ? (item.titleEn || item.origTitle || item.title)
      : (item.titleRu || item.title))
    : item.title;

  const openSource = ['lib', 'manual'].includes(item.source) ? item.source : showListControls
    ? (item.source === 'kitsu' && !item.malId && !item.alId ? 'kitsu' : activeSource)
    : item.source;
  const openId = ['lib', 'manual'].includes(openSource) ? item.key : showListControls
    ? (openSource === 'shiki'
      ? (item.shikiId || item.malId || item.id)
      : openSource === 'kitsu'
      ? (item.kitsuId || item.id)
      : (item.alId || item.malId || item.id))
    : item.id;
  const openByMal = Boolean(showListControls && openSource === 'anilist' && !item.alId && (item.malId || item.shikiId));

  const epBadge = isRead ? readingChapterBadge(item) : animeEpisodeLabel(item);

  const isGenericLibFormat = ['AnimeLib', 'MangaLib', 'RanobeLib'].includes(item.format);
  const cleanFormat = isGenericLibFormat ? '' : item.format;
  const meta = [cleanFormat, item.seasonRu].filter(Boolean).join(' · ');
  const genresStr = (item.genres || []).map(g => g.ru).slice(0, 3).join(' • ');

  const isAnnounced = item.status === 'anons' || item.status === 'NOT_YET_RELEASED';
  const watched = Math.max(0, Number(entry?.watchedEp) || 0);
  const limit = progressLimit(entry);

  const removeBtn = customListId
    ? `<button class="card-remove-btn title-remove-btn" type="button" data-remove-custom-list="${esc(customListId)}" data-remove-custom-key="${esc(item.key)}" title="Убрать из этого списка" aria-label="Убрать из этого списка">Убрать</button>`
    : `<button class="card-remove-btn title-remove-btn" type="button" data-remove-list="${esc(item.key)}" title="Убрать из списка" aria-label="Убрать из списка">Убрать</button>`;
  const listActions = `<div class="card-list-actions">${removeBtn}</div>`;
  const notifyBtn = showListControls && entry ? notificationButton(item, entry) : '';
  const notifySlot = showListControls && entry ? `<div class="card-notify-slot" data-mylist-notify>${notifyBtn}</div>` : '';

  const progressBar = showListControls && entry ? (
    isAnnounced
      ? `<div class="card-progress">
          <div class="prog-info">
            <span class="prog-ep">Анонс (${isRead ? 'глав ещё нет' : 'серий ещё нет'})</span>
            ${entry.userScore ? `<span class="prog-rate">Оценка: ★ ${esc(entry.userScore)}</span>` : ''}
          </div>
          <div class="prog-controls-row prog-controls-row-only">
            ${listActions}
          </div>
          ${notifySlot}
        </div>`
      : `<div class="card-progress">
          <div class="prog-info prog-info-editable">
            <button type="button" class="prog-ep prog-ep-btn" data-open-ep-reviews="${esc(entry.key)}" title="${isRead ? 'Оценить и прокомментировать главы' : 'Оценить и прокомментировать серии'}">
              <span>${isRead ? 'Главы' : 'Серии'}<span class="prog-total"> · ${progressLimitLabel(entry)}</span></span>
              ${(() => {
                const epStats = getEpisodeReviewStats(entry.key);
                return epStats.count
                  ? `<span class="prog-ep-rev-badge" title="${epStats.avgScore ? `Средняя оценка: ${epStats.avgScore} (${epStats.count} зап.)` : `Записей: ${epStats.count}`}">${epStats.avgScore ? `★ ${epStats.avgScore}` : epStats.count}</span>`
                  : `<span class="prog-ep-rev-badge" hidden></span>`;
              })()}
              <span class="prog-ep-chev" aria-hidden="true">▾</span>
            </button>
            ${entry.userScore ? `<span class="prog-rate">Оценка: ★ ${esc(entry.userScore)}</span>` : ''}
          </div>
          <div class="prog-controls-row">
            <div class="prog-btns" role="group" aria-label="${isRead ? 'Прогресс чтения' : 'Прогресс просмотра'}">
              <button class="prog-step" type="button" data-ep-delta="-1" data-key="${esc(item.key)}" aria-label="${isRead ? 'Убавить одну главу' : 'Убавить одну серию'}"${watched === 0 ? ' disabled' : ''}>−</button>
              <input class="prog-value" type="text" inputmode="numeric" maxlength="15" autocomplete="off" data-ep-value="${esc(item.key)}" value="${watched}" aria-label="${isRead ? 'Сколько глав прочитано' : 'Сколько серий просмотрено'}" title="Нажмите, чтобы ввести число">
              <button class="prog-step prog-step-add" type="button" data-ep-delta="1" data-key="${esc(item.key)}" aria-label="${isRead ? 'Отметить ещё одну главу' : 'Отметить ещё одну серию'}"${limit === null || watched >= limit ? ' disabled' : ''}>+</button>
            </div>
            ${listActions}
          </div>
          ${notifySlot}
        </div>`
  ) : '';

  const sharedFoot = sharedInfo ? `
    <div class="shared-card-foot">
      <div class="shared-foot-row">
        <span>${esc(getStatusLabel(sharedInfo.listStatus, isRead))}${sharedInfo.watchedEp ? ` · ${sharedInfo.watchedEp} ${isRead ? 'гл.' : 'эп.'}` : ''}</span>
        ${sharedInfo.userScore ? `<span class="prog-rate">★ ${sharedInfo.userScore}</span>` : ''}
      </div>
      ${sharedInfo.watchedDate ? `<div class="shared-foot-date">Дата: ${esc(sharedInfo.watchedDate)}</div>` : ''}
      ${sharedInfo.userNote ? `<div class="shared-foot-note" title="${esc(sharedInfo.userNote)}">«${esc(sharedInfo.userNote)}»</div>` : ''}
    </div>` : '';

  const isFav = Boolean(entry?.favorite);
  const customNames = !st && !isFav
    ? getCustomLists().filter(cl => cl.items.includes(item.key)).map(cl => cl.name)
    : [];
  const quickClass = st ? `st-${esc(st)}` : (isFav ? 'st-favorite' : (customNames.length ? 'st-custom' : ''));
  const customShort = customNames.length > 1 ? `${customNames[0]} +${customNames.length - 1}` : (customNames[0] || '');
  const quickText = st ? stLabelShort : (isFav ? 'Любимое' : (customShort || '+ В список'));
  const quickTitle = st
    ? `В списке: ${stLabelFull}${isFav ? ' · Любимое' : ''} (нажмите, чтобы изменить)`
    : (isFav ? 'В списке: Любимое (нажмите, чтобы изменить)' : (customNames.length ? `Категория: ${customNames.join(', ')} (нажмите, чтобы изменить)` : 'Выбрать статус и добавить в список'));
  return `<li>
    <article class="card" data-card-key="${esc(item.key)}">
      <button class="list-quick-btn ${quickClass} ${isFav ? 'is-fav' : ''}" type="button"
        data-quick-list="${esc(item.key)}"
        aria-haspopup="listbox"
        title="${quickTitle}">
        ${isFav ? '<svg class="fav-mini-heart" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>' : ''}
        <span>${esc(quickText)}</span>
      </button>
      <button class="card-open" type="button" data-source="${esc(openSource)}" data-id="${esc(openId)}" data-media="${esc(mediaType)}" ${openByMal ? 'data-by-mal="1"' : ''} aria-label="Подробнее: ${esc(displayTitle)}">
        <span class="poster-wrap">
          <img class="poster" ${posterAttributes(cover)}${item.source === 'lib' && cover.src === PLACEHOLDER_SVG ? ' data-lib-cover' : ''} alt="Постер «${esc(displayTitle)}»" loading="${eager ? 'eager' : 'lazy'}"${eager ? ' fetchpriority="high"' : ''} decoding="async">
          <span class="poster-grad" aria-hidden="true"></span>
          ${item.score ? `<span class="badge-score ${scoreClass(item.score)}">★ ${item.score.toFixed(1)}</span>` : ''}
        </span>
        <span class="card-body">
          <span class="card-title">${esc(displayTitle)}</span>
          ${showListControls && entry ? '' : `<span class="${isRead ? 'card-chapters' : 'card-episodes'}">${esc(epBadge)}</span>`}
          <span class="card-meta">
            ${item.score ? `<span class="list-score-pill ${scoreClass(item.score)}">★ ${item.score.toFixed(1)}</span>` : ''}
            <span class="card-meta-text">${esc(meta || item.statusRu || '')}</span>
          </span>
          ${genresStr ? `<span class="card-genres">${esc(genresStr)}</span>` : ''}
        </span>
      </button>
      ${showListControls ? progressBar : sharedFoot}
    </article>
  </li>`;
}

export function renderScheduleHTML(items) {
  const buckets = Array.from({ length: 7 }, () => []);
  const now = new Date();
  const todayIdx = weekdayMon(now);

  for (const item of items) {
    const dt = new Date(item.nextEpisodeAt);
    if (Number.isNaN(dt.getTime())) continue;
    buckets[weekdayMon(dt)].push({ item, dt });
  }

  for (const b of buckets) {
    b.sort((a, b2) => a.dt.getTime() - b2.dt.getTime());
  }

  // Порядок отображения: начиная с сегодняшнего дня вперёд на 7 дней
  const order = Array.from({ length: 7 }, (_, i) => (todayIdx + i) % 7);

  return order.map(dayIdx => {
    const list = buckets[dayIdx];
    if (!list.length) return '';
    const isToday = dayIdx === todayIdx;
    return `
      <div class="day-block ${isToday ? 'today' : ''}">
        <div class="day-head">
          <h3>
            ${esc(WEEKDAYS_RU[dayIdx])}
            ${isToday ? '<span class="today-pill">Сегодня</span>' : ''}
          </h3>
          <span class="day-count">${list.length} релиз${list.length === 1 ? '' : list.length < 5 ? 'а' : 'ов'}</span>
        </div>
        <ul class="day-list">
          ${list.map(({ item }) => {
            const nextNum = (item.episodesAired || 0) + 1;
            const time = formatLocalTime(item.nextEpisodeAt);
            const dm = formatDayMonth(item.nextEpisodeAt);
            return `<li>
              <button class="sched-item" type="button" data-source="${esc(item.source)}" data-id="${esc(item.id)}">
                <img src="${esc(item.poster)}" alt="${esc(item.title)}" loading="lazy" decoding="async" data-image-fallback="poster">
                <span class="sched-info">
                  <span class="sched-time">${esc(time)} · ${esc(dm)} · Серия ${nextNum}</span>
                  <span class="sched-title">${esc(item.title)}</span>
                  <span class="sched-meta">
                    ${item.score ? `★ ${item.score.toFixed(1)} · ` : ''}${esc(item.format || 'Онгоинг')}${item.episodes ? ` (${esc(item.episodesAired || 0)}/${esc(item.episodes)})` : ''}
                  </span>
                </span>
              </button>
            </li>`;
          }).join('')}
        </ul>
      </div>`;
  }).join('');
}

export function renderModalSkeleton(preview) {
  const title = preview?.title || 'Загрузка…';
  const cover = posterSources(preview, preview?.source === 'lib');
  return `
    <div class="sheet-main">
      <img class="sheet-poster" ${posterAttributes(cover)} alt="${esc(title)}">
      <div class="sheet-head">
        <h3 id="m-title">${esc(title)}</h3>
        ${preview?.origTitle ? `<p class="orig-names">${esc(preview.origTitle)}</p>` : ''}
        <div class="modal-loading">
          <div class="skel-line shimmer" style="height:56px;border-radius:12px"></div>
          <div class="skel-line shimmer"></div>
          <div class="skel-line shimmer"></div>
          <div class="skel-line short shimmer"></div>
        </div>
      </div>
    </div>`;
}

export function sideCharCardHTML(c, idx = 0) {
  const isSup = c.roleRaw !== 'Main';
  return `
    <button type="button" class="side-char-card" style="animation-delay:${idx * 110}ms"
      data-open-char="${esc(c.source)}:${esc(c.id)}"
      data-char-name="${esc(c.name)}"
      data-char-role="${esc(c.roleRu)}${c.cv ? ` · сэйю: ${esc(c.cv)}` : ''}"
      data-char-img="${esc(c.image)}"
      aria-label="Узнать о персонаже ${esc(c.name)}">
      <img src="${esc(c.image)}" alt="${esc(c.name)}" decoding="async" data-image-fallback="poster">
      <span class="side-char-overlay">
        <span class="side-char-tag ${isSup ? 'supporting' : ''}">${esc(c.roleRu)}</span>
        <span class="side-char-name">${esc(c.name)}</span>
        <span class="side-char-cta">Нажмите для описания →</span>
      </span>
    </button>`;
}

const ACCENT_THEMES = [
  { id: 'indigo',  name: 'Индиго',  grad: 'linear-gradient(135deg,#7c8cff,#a87cff)' },
  { id: 'sakura',  name: 'Сакура',  grad: 'linear-gradient(135deg,#f472b6,#fb7185)' },
  { id: 'emerald', name: 'Изумруд', grad: 'linear-gradient(135deg,#10b981,#34d399)' },
  { id: 'ocean',   name: 'Океан',   grad: 'linear-gradient(135deg,#38bdf8,#6366f1)' },
  { id: 'sunset',  name: 'Закат',   grad: 'linear-gradient(135deg,#f97316,#f59e0b)' },
  { id: 'ruby',    name: 'Рубин',   grad: 'linear-gradient(135deg,#ef4444,#ec4899)' },
];

export function renderAvatarInner(profile, user) {
  const av = safeImageUrl(profile?.avatar);
  const rect = profile?.avatarRect;
  let posStyle = '';
  if (rect && rect.fw > 0 && rect.fh > 0) {
    const wPct = (100 / rect.fw).toFixed(3);
    const hPct = (100 / rect.fh).toFixed(3);
    const leftPct = ((-rect.fx / rect.fw) * 100).toFixed(3);
    const topPct = ((-rect.fy / rect.fh) * 100).toFixed(3);
    posStyle = `position:absolute;max-width:none;max-height:none;width:${wPct}%;height:${hPct}%;left:${leftPct}%;top:${topPct}%;object-fit:fill`;
  } else {
    const px = Number.isFinite(Number(profile?.avatarPosX)) ? Number(profile.avatarPosX) : 50;
    const py = Number.isFinite(Number(profile?.avatarPosY)) ? Number(profile.avatarPosY) : 50;
    posStyle = `object-position:${px}% ${py}%`;
  }
  if (av) return `<img src="${esc(av)}" alt="" style="${posStyle}">`;
  const userPhoto = safeImageUrl(user?.photoURL);
  if (userPhoto) return `<img src="${esc(userPhoto)}" alt="" style="${posStyle}">`;
  return `<span class="avatar-init">${esc(((profile?.nickname || user?.displayName || user?.email || 'А')[0] || 'А').toUpperCase())}</span>`;
}

function renderProfileEditDrawer(profile, user) {
  const curAccent = profile?.accent || 'indigo';
  const hasPhoto = Boolean(safeImageUrl(profile?.avatar));
  const safeBanner = safeImageUrl(profile?.banner);
  const hasBanner = Boolean(safeBanner);
  const bannerPos = Number.isFinite(Number(profile?.bannerPos)) ? Number(profile.bannerPos) : 50;
  const showBanner = profile?.showBanner !== false;
  const showStats = profile?.showStats !== false;
  const showGenres = profile?.showGenres !== false;
  const showRecent = profile?.showRecent !== false;

  return `
    <div class="profile-editor">
      <div class="profile-editor-head">
        <h4>Настройка профиля</h4>
      </div>

      <div class="profile-editor-grid">
        <div class="pers-section">
          <span class="pers-label">Аватар</span>
          <div class="avatar-upload-box">
            <label class="avatar-pick-circle" title="Загрузить фото с устройства">
              ${renderAvatarInner(profile, user)}
              <span class="avatar-upload-label">Загрузить фото</span>
              <input type="file" id="pers-avatar-file" accept="image/*" hidden>
            </label>
            <div class="avatar-upload-actions" style="flex:1">
              ${hasPhoto ? `
                <div class="crop-btn-row">
                  <button type="button" class="btn-secondary avatar-file-btn" id="pers-avatar-crop">Выбрать область</button>
                  <button type="button" class="remove-list-btn" id="pers-avatar-clear" style="margin-left:0">Удалить фото</button>
                </div>
                <span class="avatar-hint">Нажмите «Выбрать область», чтобы сдвинуть или приблизить фото прямо внутри круга.</span>
              ` : '<span class="avatar-hint">Нажмите на круг слева, чтобы загрузить фото и сразу выбрать нужную область.</span>'}
            </div>
          </div>
        </div>

        <div class="pers-section">
          <span class="pers-label">Шапка-баннер профиля</span>
          <div class="banner-upload-box">
            <label class="banner-mini-prev" title="Загрузить баннер с устройства"
              style="${hasBanner ? `background-image:url('${safeCssUrl(safeBanner)}');background-position:center ${bannerPos}%` : ''}">
              <span class="banner-cam-pill">Загрузить фото</span>
              <input type="file" id="pers-banner-file" accept="image/*" hidden>
            </label>
            <div class="avatar-upload-actions" style="flex:1">
              ${hasBanner ? `
                <div class="crop-btn-row">
                  <button type="button" class="btn-secondary avatar-file-btn" id="pers-banner-crop">Выбрать область</button>
                  <button type="button" class="remove-list-btn" id="pers-banner-clear" style="margin-left:0">Удалить баннер</button>
                </div>
                <span class="avatar-hint">Нажмите «Выбрать область», чтобы перетащить и кадрировать баннер прямо в окне.</span>
              ` : '<span class="avatar-hint">Нажмите на прямоугольник слева, чтобы загрузить баннер и выбрать область.</span>'}
            </div>
          </div>
        </div>
      </div>

      <div class="pers-section">
        <span class="pers-label">Какие блоки и картинки показывать в профиле</span>
        <div class="toggle-chips-row">
          <label class="toggle-chip"><input type="checkbox" id="vis-banner" ${showBanner ? 'checked' : ''}><span>Шапка-баннер</span></label>
          <label class="toggle-chip"><input type="checkbox" id="vis-stats" ${showStats ? 'checked' : ''}><span>Статистика</span></label>
          <label class="toggle-chip"><input type="checkbox" id="vis-genres" ${showGenres ? 'checked' : ''}><span>Любимые жанры</span></label>
          <label class="toggle-chip"><input type="checkbox" id="vis-recent" ${showRecent ? 'checked' : ''}><span>Карточки тайтлов</span></label>
        </div>
      </div>

      <div class="pers-section">
        <span class="pers-label">Цветовая тема сайта</span>
        <div class="accent-cards-grid">
          ${ACCENT_THEMES.map(a => `
            <button type="button" class="accent-card-btn ${curAccent === a.id ? 'active' : ''}" data-accent="${a.id}">
              <span class="accent-dot" style="background:${a.grad}"></span>
              <span>${esc(a.name)}</span>
            </button>`).join('')}
        </div>
      </div>

      <div class="pers-section">
        <span class="pers-label">Никнейм и статус</span>
        <div class="profile-inputs-row">
          <input type="text" id="pers-nick" maxlength="28" placeholder="Введите ваш никнейм" value="${esc(profile?.nickname || '')}">
          <input type="text" id="pers-bio" maxlength="80" placeholder="Короткий статус или девиз профиля" value="${esc(profile?.bio || '')}">
        </div>
      </div>

      <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;align-items:center">
        <div class="profile-danger-actions">
          <button type="button" class="remove-list-btn" id="pers-reset-account">Сбросить профиль и списки</button>
          ${user ? '<button type="button" class="remove-list-btn" id="pers-delete-account">Удалить аккаунт</button>' : ''}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn-secondary" id="pers-cancel-2">Отмена</button>
          <button type="button" class="btn-primary" id="pers-save">Сохранить изменения</button>
        </div>
      </div>
    </div>`;
}

export function renderAuthModalHTML(authState, tab = 'login', stats = {}, profile = {}, editingProfile = false, profileFilter = { media: 'all', genre: '', status: '' }) {
  if (authState.user || tab === 'profile') {
    const u = authState.user;
    const displayName = profile?.nickname || u?.displayName || u?.email?.split('@')[0] || 'Ваш профиль';
    const safeBanner = safeImageUrl(profile?.banner);
    const hasBanner = Boolean(safeBanner);
    const syncText = !u ? 'Локальный режим — данные сохраняются только в этом браузере'
      : authState.sync === 'syncing' ? 'Синхронизация с облаком…'
      : authState.sync === 'error' ? `Ошибка синхронизации: ${authState.error || ''}`
      : 'Профиль и списки синхронизированы в облаке';

    const topGenres = stats.topGenres || [];
    const allItems = stats.all || stats.recent || [];
    const activeMedia = profileFilter?.media || 'all';
    const activeGenre = profileFilter?.genre || '';
    const activeStatus = profileFilter?.status || '';
    const mediaCounts = stats.mediaCounts || { all: allItems.length, anime: 0, manga: 0, manhwa: 0, manhua: 0, ranobe: 0 };
    const isReadTab = isReadMedia(activeMedia);
    const hasMixed = activeMedia === 'all' && ((mediaCounts.manga || 0) + (mediaCounts.manhwa || 0) + (mediaCounts.manhua || 0) + (mediaCounts.ranobe || 0) > 0) && mediaCounts.anime > 0;
    const watchLbl = isReadTab ? 'Читаю' : hasMixed ? 'В процессе' : 'Смотрю';
    const doneLbl = isReadTab ? 'Прочитано' : hasMixed ? 'Завершено' : 'Просмотрено';
    const epLbl = isReadTab ? 'Глав прочитано' : hasMixed ? 'Серий и глав' : 'Серий просмотрено';
    const secNames = { all: 'Все', anime: 'Аниме', manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', ranobe: 'Ранобэ' };

    const bannerPos = Number.isFinite(Number(profile?.bannerPos)) ? Number(profile.bannerPos) : 50;
    const showBanner = profile?.showBanner !== false;
    const showStats = profile?.showStats !== false;
    const showGenres = profile?.showGenres !== false;
    const showRecent = profile?.showRecent !== false;

    const cardSize = ['small', 'medium', 'large'].includes(profile?.profileCardSize) ? profile.profileCardSize : 'medium';
    const showAllItems = Boolean(profileFilter?.showAll);

    let filteredItems = allItems;
    let listTitle = activeMedia === 'all'
      ? `Все ваши тайтлы (${allItems.length})`
      : `Ваши тайтлы: ${secNames[activeMedia] || activeMedia} (${allItems.length})`;
    if (activeGenre) {
      filteredItems = allItems.filter(it => (it.genres || []).some(g => (g?.ru || g) === activeGenre));
      listTitle = `Жанр «${activeGenre}» (${filteredItems.length})`;
    } else if (activeStatus === 'favorite') {
      filteredItems = allItems.filter(it => Boolean(it.favorite));
      listTitle = `Любимое (${filteredItems.length})`;
    } else if (activeStatus) {
      filteredItems = allItems.filter(it => it.listStatus === activeStatus);
      listTitle = `${getStatusLabel(activeStatus, isReadTab)} (${filteredItems.length})`;
    }
    const PAGE_LIMIT = 48;
    const hasMoreItems = !showAllItems && filteredItems.length > PAGE_LIMIT;
    const shownItems = hasMoreItems ? filteredItems.slice(0, PAGE_LIMIT) : filteredItems;

    return `
      <div class="profile-fullpage ${showBanner ? '' : 'no-banner'}" id="profile-fullpage">
        <div class="profile-ambient-halo" aria-hidden="true" ${showBanner && hasBanner ? `style="background-image:url('${safeCssUrl(safeBanner)}')"` : ''}></div>

        <div class="profile-content-wrap">
          <div class="profile-hero-card">
            <div class="profile-hero-banner ${hasBanner ? 'has-img' : ''}" id="profile-hero-banner" ${showBanner ? '' : 'hidden'}
              ${hasBanner ? `data-open-banner="${esc(safeBanner)}" title="Нажмите, чтобы открыть шапку целиком"` : ''}>
              ${hasBanner ? `<img class="profile-banner-img" src="${esc(safeBanner)}" alt="Шапка профиля" style="object-position:center ${bannerPos}%">` : ''}
              <div class="profile-hero-fade"></div>
              ${hasBanner ? '<span class="banner-zoom-pill" aria-hidden="true">⤢</span>' : ''}
            </div>

            <div class="profile-identity-row">
              <div class="profile-avatar-xl" id="profile-avatar-xl">${renderAvatarInner(profile, u)}</div>
              <div class="profile-identity-text">
                <h3 id="auth-title">${esc(displayName)}</h3>
                ${profile?.bio ? `<p class="profile-bio">${esc(profile.bio)}</p>` : ''}
                <p class="profile-sync-line">${esc(syncText)}</p>
              </div>
              <div class="profile-identity-actions">
                <button type="button" class="btn-primary btn-ic" id="pers-toggle-edit">
                  ${editingProfile
                    ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg><span>Закрыть редактор</span>'
                    : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"></path><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"></path></svg><span>Настроить профиль</span>'}
                </button>
                ${u ? `
                  <button class="btn-secondary" type="button" id="auth-sync-now" title="Синхронизировать с облаком">↻ Синхр.</button>
                  <button class="btn-secondary" type="button" id="auth-logout">Выйти</button>
                ` : `
                  <button class="btn-secondary" type="button" data-auth-tab="login">Войти в аккаунт</button>
                `}
              </div>
            </div>
          </div>

          ${!u ? `
            <div class="local-storage-note">
              <div class="local-storage-note-text">
                <strong>Как хранятся данные без входа:</strong> ваши списки тайтлов, серии и настройки профиля сохраняются локально в этом браузере и не пропадут после перезагрузки страницы. Но они не переносятся на другие устройства и могут стереться при очистке кэша/данных браузера.
              </div>
            </div>` : ''}

          ${editingProfile ? renderProfileEditDrawer(profile, u) : ''}

          <div class="profile-media-bar" role="tablist" aria-label="Раздел профиля">
            ${['all', 'anime', 'manga', 'manhwa', 'manhua', 'ranobe'].map(m => `
              <button type="button" class="subtab" role="tab" data-profile-media="${m}" aria-selected="${activeMedia === m}">
                ${esc(secNames[m])} <span class="cnt">${mediaCounts[m] || 0}</span>
              </button>`).join('')}
          </div>

          <div class="profile-stats-wrap" id="prof-sec-stats" ${showStats ? '' : 'hidden'}>
            <div class="profile-highlights-grid">
              <div class="profile-hl-card hl-eps">
                <span class="profile-hl-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                </span>
                <div class="profile-hl-body">
                  <span class="profile-hl-num">${stats.eps || 0}</span>
                  <span class="profile-hl-lbl">${esc(epLbl)}</span>
                </div>
              </div>
              <div class="profile-hl-card hl-time">
                <span class="profile-hl-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>
                </span>
                <div class="profile-hl-body">
                  <span class="profile-hl-num">${esc(stats.timeText || '0 ч.')}</span>
                  <span class="profile-hl-lbl">${esc(isReadTab ? 'Время чтения' : hasMixed ? 'Потрачено времени' : 'Время просмотра')}</span>
                </div>
              </div>
              <div class="profile-hl-card hl-avg">
                <span class="profile-hl-ic" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                </span>
                <div class="profile-hl-body">
                  <span class="profile-hl-num">${stats.avg ? `${stats.avg} / 10` : '—'}</span>
                  <span class="profile-hl-lbl">Средняя оценка</span>
                </div>
              </div>
            </div>

            <div class="profile-stats-grid">
              <button type="button" class="stat-cell stat-btn ${!activeStatus && !activeGenre ? 'active' : ''}" data-profile-status="">
                <span class="stat-num">${stats.count || 0}</span><span class="stat-lbl">Всего тайтлов</span>
              </button>
              <button type="button" class="stat-cell stat-btn ${activeStatus === 'favorite' ? 'active' : ''}" data-profile-status="favorite">
                <span class="stat-num">${stats.favorites || 0}</span><span class="stat-lbl">Любимое</span>
              </button>
              <button type="button" class="stat-cell stat-btn ${activeStatus === 'watching' ? 'active' : ''}" data-profile-status="watching">
                <span class="stat-num">${stats.watching || 0}</span><span class="stat-lbl">${esc(watchLbl)}</span>
              </button>
              <button type="button" class="stat-cell stat-btn ${activeStatus === 'completed' ? 'active' : ''}" data-profile-status="completed">
                <span class="stat-num">${stats.completed || 0}</span><span class="stat-lbl">${esc(doneLbl)}</span>
              </button>
              <button type="button" class="stat-cell stat-btn ${activeStatus === 'planned' ? 'active' : ''}" data-profile-status="planned">
                <span class="stat-num">${stats.planned || 0}</span><span class="stat-lbl">В планах</span>
              </button>
            </div>
          </div>

          ${topGenres.length ? `
            <div class="profile-block profile-genres-bar" id="prof-sec-genres" ${showGenres ? '' : 'hidden'}>
              <div class="profile-genres-inline">
                <span class="profile-genres-label">Любимые жанры</span>
                <div class="status-dropdown profile-genre-dropdown" id="profile-genre-dropdown">
                  <button type="button" class="status-trigger profile-genre-trigger ${activeGenre ? 'has-filter' : ''}" id="profile-genre-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="profile-genre-menu">
                    <span class="status-trigger-main">
                      <span class="status-trigger-label">${activeGenre ? esc(activeGenre) : 'Все жанры'}</span>
                      <span class="profile-genre-cnt">${activeGenre ? (topGenres.find(([g]) => g === activeGenre)?.[1] ?? '') : allItems.length}</span>
                    </span>
                    <svg class="status-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m6 9 6 6 6-6"></path>
                    </svg>
                  </button>
                  <div class="status-menu profile-genre-menu" id="profile-genre-menu" role="listbox" aria-label="Фильтр по любимым жанрам" hidden>
                    <button type="button" class="status-opt ${!activeGenre ? 'is-selected' : ''}" role="option" aria-selected="${!activeGenre}" data-profile-genre="">
                      <span class="status-opt-label">Все жанры</span>
                      <span class="profile-genre-opt-cnt">${allItems.length}</span>
                      <span class="status-opt-check" aria-hidden="true">✓</span>
                    </button>
                    ${topGenres.map(([g, count]) => `
                      <button type="button" class="status-opt ${activeGenre === g ? 'is-selected' : ''}" role="option" aria-selected="${activeGenre === g}" data-profile-genre="${esc(g)}">
                        <span class="status-opt-label">${esc(g)}</span>
                        <span class="profile-genre-opt-cnt">${count}</span>
                        <span class="status-opt-check" aria-hidden="true">✓</span>
                      </button>`).join('')}
                  </div>
                </div>
                ${activeGenre ? '<button type="button" class="link-btn profile-genre-reset" id="profile-genre-reset">Сбросить</button>' : ''}
              </div>
            </div>` : ''}

          ${allItems.length && !showRecent && !activeGenre && !activeStatus ? `
            <div class="local-storage-note" style="margin-top:4px">
              <div class="local-storage-note-text">
                Блок «Карточки тайтлов» сейчас скрыт в настройках видимости профиля (все ваши <strong>${allItems.length}</strong> тайтлов на месте).
              </div>
              <button type="button" class="btn-primary" id="prof-show-cards-now">Показать тайтлы</button>
            </div>` : ''}

          ${allItems.length ? `
            <div class="profile-block" id="prof-sec-recent" ${(showRecent || activeGenre || activeStatus) ? '' : 'hidden'}>
              <div class="profile-block-head">
                <h4>${esc(listTitle)}</h4>
                <div class="profile-list-controls">
                  <div class="profile-size-switcher" role="group" aria-label="Размер карточек в профиле">
                    <button type="button" class="size-chip ${cardSize === 'small' ? 'active' : ''}" data-profile-size="small" aria-pressed="${cardSize === 'small'}">Мелкие</button>
                    <button type="button" class="size-chip ${cardSize === 'medium' ? 'active' : ''}" data-profile-size="medium" aria-pressed="${cardSize === 'medium'}">Средние</button>
                    <button type="button" class="size-chip ${cardSize === 'large' ? 'active' : ''}" data-profile-size="large" aria-pressed="${cardSize === 'large'}">Крупные</button>
                  </div>
                  ${activeGenre ? `<button type="button" class="link-btn" data-profile-genre-catalog="${esc(activeGenre)}">Найти ещё в каталоге →</button>` : ''}
                  ${(activeGenre || activeStatus) ? '<button type="button" class="link-btn" id="profile-filter-clear">✕ Сбросить</button>' : ''}
                </div>
              </div>
              ${shownItems.length ? `
                <div class="profile-recent-grid size-${esc(cardSize)}" id="profile-recent-grid">
                  ${shownItems.map(it => {
                    const isRead = isReadMedia(it.mediaType);
                    const secTag = secNames[it.mediaType || 'anime'] || 'Аниме';
                    return `
                    <button type="button" class="profile-mini-card" data-profile-open="${esc(it.key)}">
                      <span class="pmc-poster-wrap">
                        <img src="${esc(it.poster || PLACEHOLDER_SVG)}" alt="${esc(it.titleRu || it.title)}" loading="lazy" decoding="async" data-image-fallback="poster">
                        ${it.userScore ? `<span class="pmc-score">★ ${esc(it.userScore)}</span>` : ''}
                      </span>
                      <span class="pmc-info">
                        <span class="pmc-title">${esc(it.titleRu || it.title)}</span>
                        <span class="pmc-meta">${activeMedia === 'all' ? `${esc(secTag)} · ` : ''}${it.listStatus ? esc(getStatusLabel(it.listStatus, isRead)) : (it.favorite ? 'Любимое' : 'В категории')}${it.watchedEp ? ` · ${esc(it.watchedEp)} ${isRead ? 'гл.' : 'эп.'}` : ''}${it.userScore ? ` · ★ ${esc(it.userScore)}` : ''}</span>
                      </span>
                    </button>`;
                  }).join('')}
                </div>
                ${hasMoreItems ? `<div class="profile-more-wrap"><button type="button" class="btn-secondary" id="profile-show-all">Показать все (${filteredItems.length})</button></div>` : ''}` : '<p class="heading-sub">В этой выборке пока нет тайтлов.</p>'}
            </div>` : ''}
        </div>
      </div>`;
  }

  const isReg = tab === 'register';
  return `
    <div class="auth-card-center auth-card-modern">
      <div class="auth-hero-badge" aria-hidden="true">А</div>
      <h3 id="auth-title">${isReg ? 'Создать аккаунт' : 'С возвращением'}</h3>
      <p class="auth-sub">${isReg ? 'Списки, «Любимое», оценки и оформление профиля будут всегда с вами на любом устройстве.' : 'Войдите, чтобы синхронизировать списки, оценки и профиль в облаке.'}</p>
      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab ${!isReg ? 'active' : ''}" data-auth-tab="login">Вход</button>
        <button type="button" class="auth-tab ${isReg ? 'active' : ''}" data-auth-tab="register">Регистрация</button>
      </div>
      <div class="auth-error" id="auth-error" hidden></div>
      <form class="auth-form" id="auth-form">
        ${isReg ? `
          <label class="auth-field">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M5 20a7 7 0 0 1 14 0"></path></svg>
            <input type="text" id="auth-name" placeholder="Ваш никнейм" autocomplete="nickname">
          </label>` : ''}
        <label class="auth-field">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><polyline points="3 7 12 13 21 7"></polyline></svg>
          <input type="email" id="auth-email" placeholder="Электронная почта" required autocomplete="email">
        </label>
        <label class="auth-field">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
          <input type="password" id="auth-pass" placeholder="Пароль (минимум 6 символов)" required minlength="6" autocomplete="${isReg ? 'new-password' : 'current-password'}">
          <button type="button" class="auth-eye-btn" id="auth-pass-toggle" aria-label="Показать пароль" aria-pressed="false" title="Показать пароль">
            <svg class="eye-open" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            <svg class="eye-off" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 5c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
          </button>
        </label>
        <button class="btn-primary auth-submit-btn" type="submit" id="auth-submit">${isReg ? 'Создать аккаунт' : 'Войти'}</button>
      </form>
      <div class="auth-divider"><span>или</span></div>
      <button class="btn-secondary auth-google-btn" type="button" id="auth-google">
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.8 9.2-7.3 0-.5-.1-.9-.1-1.3H12z"/>
        </svg>
        <span>Продолжить с Google</span>
      </button>
      <button class="link-btn auth-local-link" type="button" data-auth-tab="profile">Открыть локальный профиль без входа →</button>
    </div>
  `;
}

export function charCardHTML(c) {
  return `
    <li class="char-card">
      <button type="button" class="char-btn"
        data-open-char="${esc(c.source)}:${esc(c.id)}"
        data-char-name="${esc(c.name)}"
        data-char-role="${esc(c.roleRu)}${c.cv ? ` · сэйю: ${esc(c.cv)}` : ''}"
        data-char-img="${esc(c.image)}"
        aria-label="Подробнее о персонаже ${esc(c.name)}">
        <img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" decoding="async" data-image-fallback="poster">
        <span class="char-name">${esc(c.name)}</span>
        <span class="char-role ${c.roleRaw === 'Main' ? 'main' : ''}">${esc(c.roleRu)}${c.cv ? ` · ${esc(c.cv)}` : ''}</span>
      </button>
    </li>`;
}

export function renderCharacterSkeleton(preview) {
  return `
    <div class="char-layout">
      <img class="char-portrait" src="${esc(preview?.image || PLACEHOLDER_SVG)}" alt="${esc(preview?.name || 'Персонаж')}" data-image-fallback="poster">
      <div class="char-info">
        <h3 id="c-title">${esc(preview?.name || 'Загрузка…')}</h3>
        ${preview?.role ? `<span class="char-role-pill">${esc(preview.role)}</span>` : ''}
        <div class="modal-loading">
          <div class="skel-line shimmer"></div>
          <div class="skel-line shimmer"></div>
          <div class="skel-line short shimmer"></div>
        </div>
      </div>
    </div>`;
}

export function renderCharacterFull(ch, roleText = '', fromTitle = null) {
  const ft = fromTitle || ch.fromTitle || null;
  const chKey = tierCharacterKey({ ...ch, fromTitle: ft });
  const inTier = isCharSavedForTier(chKey);
  return `
    <div class="char-layout">
      <button type="button" class="char-portrait-btn" data-open-poster="${esc(ch.image)}" aria-label="Открыть портрет в полном размере" title="Нажмите, чтобы увеличить">
        <img class="char-portrait" src="${esc(ch.image)}" alt="${esc(ch.name)}" data-image-fallback="poster">
      </button>
      <div class="char-info">
        <h3 id="c-title" class="copyable-text" data-copy-text="${esc(ch.name)}" title="Нажмите, чтобы скопировать имя">${esc(ch.name)}</h3>
        ${ch.altNames?.length ? `<p class="orig-names copyable-text" data-copy-text="${esc(ch.altNames[0])}" title="Нажмите, чтобы скопировать">${esc(ch.altNames.join(' · '))}</p>` : ''}
        <div class="char-pills-row">
          ${roleText ? `<span class="char-role-pill">${esc(roleText)}</span>` : ''}
          ${ft?.id && ft?.title ? `<button type="button" class="char-from-title-btn" data-open-from-title="1" data-ft-source="${esc(ft.source || 'shiki')}" data-ft-id="${esc(ft.id)}" data-ft-media="${esc(ft.mediaType || 'anime')}">Из тайтла: ${esc(ft.title)} ↗</button>` : ''}
        </div>
        <div class="char-desc">${ch.descriptionHtml || 'Описание персонажа пока не добавлено.'}</div>
        <div class="char-actions-row">
          ${ch.image && /^https?:\/\//i.test(ch.image) ? `<button type="button" class="btn-primary" data-set-char-avatar="${esc(ch.image)}">Поставить на аватар</button>` : ''}
          <button type="button" class="btn-secondary ${inTier ? 'is-in-tier' : ''}" data-toggle-char-tier="${esc(chKey)}">${inTier ? 'В тир-листе ✓' : '+ В тир-лист'}</button>
          ${normalizeUrl(ch.externalUrl) ? `<a class="btn-secondary" href="${esc(normalizeUrl(ch.externalUrl))}" target="_blank" rel="noopener noreferrer">${esc(ch.externalLabel)}</a>` : ''}
        </div>
      </div>
    </div>`;
}

const WATCH_PROVIDERS = [
  { name: 'AniLiberty', url: q => `https://www.aniliberty.top/anime/catalog?search=${q}`, badge: 'Озвучка' },
  { name: 'AnimeLib', url: q => `https://animelib.org/ru/catalog?q=${q}`, badge: 'Плееры' },
  { name: 'YummyAnime', url: q => `https://old.yummyani.me/search?word=${q}`, badge: 'Каталог' },
  { name: 'AnimeGO', url: q => `https://animego.org/search/all?q=${q}`, badge: 'Суб / Озв' },
];

const MANGA_PROVIDERS = [
  { name: 'MangaLib', url: q => `https://mangalib.me/ru/catalog?q=${q}`, badge: 'Читалка' },
  { name: 'Remanga', url: q => `https://remanga.org/search?field=titles&query=${q}`, badge: 'Каталог' },
];

const RANOBE_PROVIDERS = [
  { name: 'RanobeLib', url: q => `https://ranobelib.me/ru/catalog?q=${q}`, badge: 'Читалка' },
  { name: 'RuRanobe', url: q => `https://ruranobe.ru/projects?query=${q}`, badge: 'Переводы' },
];

function renderWatchBoxHTML(d, mediaType, isRead) {
  const searchTitle = (d.title || d.altTitles?.[0] || '').trim();
  if (!searchTitle) return '';
  const qEnc = encodeURIComponent(searchTitle);
  const providers = mediaType === 'ranobe'
    ? RANOBE_PROVIDERS
    : isRead
    ? MANGA_PROVIDERS
    : WATCH_PROVIDERS;

  return `
    <div class="watch-box">
      <div class="watch-head">
        <span class="watch-title">${isRead ? 'Где читать' : 'Где смотреть'}</span>
        <span class="watch-sub">Поиск по названию на стороннем сервисе</span>
      </div>
      <div class="watch-links">
        ${providers.map(p => `
          <a class="watch-chip" href="${esc(p.url(qEnc))}" target="_blank" rel="noopener noreferrer">
            <span class="watch-chip-name">${esc(p.name)}</span>
            <span class="watch-chip-badge">${esc(p.badge)}</span>
            <span class="watch-chip-ext" aria-hidden="true">↗</span>
          </a>
        `).join('')}
      </div>
    </div>`;
}

export function renderModalFull(d) {
  const cover = posterSources(d, true);
  const entry = getListEntry(d.key);
  const listStatus = entry?.listStatus || '';
  const watchedEp = entry?.watchedEp || 0;
  const userScore = entry?.userScore || 0;
  const mediaType = d.mediaType || 'anime';
  const isRead = isReadMedia(mediaType);

  const countdown = isRead ? null : formatCountdown(d.nextEpisodeAt);
  const epValue = isRead
    ? readingChapterBadge(d)
    : (d.status === 'ongoing' || d.status === 'RELEASING'
      ? (d.episodesAired ? `${d.episodesAired}${d.episodes ? ` из ${esc(d.episodes)}` : ''}` : (d.episodes || '—'))
      : (d.episodes || '—'));

  const facts = isRead ? [
    ['Оценка', d.score ? `★ ${d.score.toFixed(1)} / 10` : null],
    ['Формат', d.format],
    ['Статус', d.statusRu],
    ['Тома', d.volumes || null],
    ['Начало выхода', d.airedRu],
    ['Автор', d.authors?.length ? d.authors.join(', ') : null],
    ['Издатель', d.studios?.length ? d.studios.join(', ') : null],
  ].filter(([, v]) => v) : [
    ['Оценка', d.score ? `★ ${d.score.toFixed(1)} / 10` : null],
    ['Формат', d.format],
    ['Статус', d.statusRu],
    ['Эпизоды', epValue !== '—' ? epValue : null],
    ['Длительность', d.duration ? `${d.duration} мин.` : null],
    ['Премьера', d.airedRu],
    ['Сезон', d.seasonRu],
    ['Студия', d.studios.length ? d.studios.join(', ') : null],
    ['Автор оригинала', d.authors?.length ? d.authors.join(', ') : null],
    ['Режиссёр', d.directors?.length ? d.directors.join(', ') : null],
    ['Возраст', d.ratingRu],
  ].filter(([, v]) => v);

  const visibleChars = d.characters.slice(0, 12);
  const extraCharsCount = Math.max(0, d.characters.length - 12);

  const customLists = getCustomLists();
  const inList = Boolean(entry);
  const isAnnounced = d.status === 'anons' || d.status === 'NOT_YET_RELEASED';
  const showEpControls = Boolean(inList && !isAnnounced);
  const isFav = Boolean(entry?.favorite);

  const scoreOpts = Array.from({ length: 10 }, (_, i) => 10 - i)
    .map(n => `<option value="${n}" ${userScore === n ? 'selected' : ''}>${n}</option>`).join('');

  const epRevStats = getEpisodeReviewStats(d.key);
  const yearMatch = String(d.airedRu || '').match(/\b(19|20)\d{2}\b/);
  const seasonYearBadge = d.seasonRu || (yearMatch ? `${yearMatch[0]} г.` : '');
  const titleBadges = [
    { text: isRead ? epValue : animeEpisodeLabel(d), accent: false, toggleEpReviews: !isAnnounced },
    seasonYearBadge ? { text: seasonYearBadge, accent: true } : null,
    d.format ? { text: d.format, accent: false } : null,
    d.statusRu ? { text: d.statusRu, accent: false } : null,
    d.ratingRu ? { text: d.ratingRu.split(' ')[0], accent: false } : null,
  ].filter(Boolean);

  return `
    <div class="sheet-main">
      <button type="button" class="sheet-poster-btn" data-open-poster="${esc(cover.src)}" aria-label="Открыть обложку в полном размере" title="Нажмите, чтобы открыть обложку в полном размере">
        <img class="sheet-poster" ${posterAttributes(cover)} alt="Постер «${esc(d.title)}»" fetchpriority="high" decoding="async">
        <span class="poster-zoom-badge" aria-hidden="true">⤢</span>
      </button>
      <div class="sheet-head">
        <h3 id="m-title" class="copyable-text" data-open-title-copy="1" title="Нажмите, чтобы выбрать и скопировать название">${esc(d.title)}</h3>
        ${d.altTitles.length ? `<p class="orig-names copyable-text" data-open-title-copy="1" title="Нажмите, чтобы выбрать и скопировать нужное название">${esc(d.altTitles.join(' · '))}</p>` : ''}
        ${titleBadges.length ? `<div class="title-meta-pills">${titleBadges.map(b => b.toggleEpReviews ? `<button type="button" class="title-meta-pill title-meta-pill-btn ${b.accent ? 'is-accent' : ''}" data-toggle-ep-reviews="1" title="${isRead ? 'Оценить и прокомментировать главы' : 'Оценить и прокомментировать серии'}">${esc(b.text)} <span aria-hidden="true">▾</span></button>` : `<span class="title-meta-pill ${b.accent ? 'is-accent' : ''}">${esc(b.text)}</span>`).join('')}</div>` : ''}
        ${countdown ? `<div class="next-ep-pill"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><span>${esc(countdown)}</span></div>` : ''}

        <div class="tracker-box" id="tracker-box">
          <div class="tracker-row">
            <div class="status-dropdown" id="m-list-dropdown">
              <button type="button" class="status-trigger ${listStatus ? `st-${esc(listStatus)}` : ''}" id="m-list-status" aria-haspopup="listbox" aria-expanded="false" aria-controls="m-list-menu">
                <span class="status-trigger-main">
                  <span class="status-dot ${listStatus ? `st-${esc(listStatus)}` : ''}" aria-hidden="true"></span>
                  <span class="status-trigger-label" id="m-list-status-label">${listStatus ? esc(getStatusLabel(listStatus, isRead, false)) : (inList ? '+ Выбрать статус' : '+ Добавить в список')}</span>
                </span>
                <svg class="status-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6"></path>
                </svg>
              </button>
              <div class="status-menu" id="m-list-menu" role="listbox" aria-label="Статус в вашем списке" hidden>
                ${LIST_STATUSES.map(s => `
                  <button type="button" class="status-opt ${listStatus === s.id ? 'is-selected' : ''}" role="option" aria-selected="${listStatus === s.id}" data-status-val="${esc(s.id)}">
                    <span class="status-dot st-${esc(s.id)}" aria-hidden="true"></span>
                    <span class="status-opt-label">${esc(isRead ? s.readLabel : s.label)}</span>
                    <span class="status-opt-check" aria-hidden="true">✓</span>
                  </button>`).join('')}
                ${customLists.length ? `
                  <div class="qpop-sep" aria-hidden="true"></div>
                  <div class="qpop-sec-lbl">Мои категории</div>
                  ${customLists.map(cl => {
                    const active = cl.items.includes(d.key);
                    return `
                      <button type="button" class="status-opt status-opt-custom ${active ? 'is-selected' : ''}" role="option" aria-selected="${active}" data-m-custom-list="${esc(cl.id)}">
                        <span class="status-dot st-custom" aria-hidden="true"></span>
                        <span class="status-opt-label">${esc(cl.name)}</span>
                        <span class="status-opt-check" aria-hidden="true">✓</span>
                      </button>`;
                  }).join('')}` : ''}
                <button type="button" class="status-opt status-opt-clear" role="option" aria-selected="false" data-status-val="" ${inList ? '' : 'hidden'}>
                  <span class="status-opt-label">Убрать из списка</span>
                </button>
              </div>
            </div>

            <button type="button" class="fav-toggle-btn ${isFav ? 'is-fav' : ''}" id="m-fav-btn" aria-pressed="${isFav}" title="Любимое">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
              <span>Любимое</span>
            </button>

            <div class="ep-stepper" id="m-ep-wrap" title="${isRead ? 'Сколько глав вы уже прочитали' : 'Сколько серий вы уже посмотрели'}" ${showEpControls ? '' : 'hidden'}>
              <button type="button" class="ep-list-trigger" id="m-ep-list-btn" aria-expanded="false" aria-controls="m-ep-reviews-panel" title="${isRead ? 'Оценить и прокомментировать главы' : 'Оценить и прокомментировать серии'}">
                <span>${isRead ? 'Главы' : 'Серии'}</span>
                <span class="ep-list-rev-count" id="m-ep-rev-count"${epRevStats.count ? '' : ' hidden'}>${epRevStats.count}</span>
                <span class="ep-list-chev" aria-hidden="true">▾</span>
              </button>
              <button type="button" class="mini-btn" id="m-ep-dec" aria-label="${isRead ? 'Минус глава' : 'Минус серия'}">−</button>
              <input type="text" inputmode="numeric" pattern="[0-9]*" id="m-ep-input" value="${esc(watchedEp)}" aria-label="${isRead ? 'Сколько глав вы уже прочитали' : 'Сколько серий вы уже посмотрели'}">
              <span id="m-ep-limit">${progressLimit(d) === null ? '' : `/ ${progressLimit(d)}`}</span>
              <button type="button" class="mini-btn" id="m-ep-inc" aria-label="${isRead ? 'Плюс глава' : 'Плюс серия'}">+</button>
            </div>

            <div class="select-wrap score-select-wrap" id="m-user-score-wrap" ${inList ? '' : 'hidden'}>
              <select id="m-user-score" aria-label="Ваша личная оценка">
                <option value="0">Оценка</option>
                ${scoreOpts}
              </select>
            </div>
          </div>
          <div class="tracker-hint" id="m-tracker-hint" ${showEpControls ? '' : 'hidden'}>
            ${isRead ? '«Главы» — ваш личный счётчик: сколько глав вы уже прочитали.' : '«Серии» — ваш личный счётчик: сколько серий этого аниме вы уже посмотрели.'}
          </div>
          <div class="ep-reviews-panel" id="m-ep-reviews-panel" hidden></div>
          <div class="tracker-personal" id="m-personal-wrap">
            <div class="personal-date-row" id="m-date-wrap">
              <label class="personal-lbl" for="m-watch-date">${isRead ? 'Дата прочтения:' : 'Дата просмотра:'}</label>
              <input type="date" class="personal-date-input" id="m-watch-date" value="${esc(getUserDate(d.key))}">
              <button type="button" class="mini-pill-btn" id="m-date-today">Сегодня</button>
              <button type="button" class="mini-pill-btn" id="m-date-clear" ${getUserDate(d.key) ? '' : 'hidden'}>Сбросить</button>
              <button type="button" class="mini-pill-btn ep-notify-btn ${entry?.notifyEp === false ? 'is-muted' : 'is-on'}" id="m-ep-notify" aria-pressed="${entry?.notifyEp !== false}" ${!inList ? 'hidden' : ''}><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg><span class="ep-notify-lbl">${esc(episodeNotificationLabel(entry?.notifyEp !== false, d, false))}</span></button>
            </div>
            <textarea class="personal-note-input" id="m-user-note" rows="2" maxlength="1000" placeholder="Личный комментарий или мнение о тайтле (сохраняется всегда, видно только вам)…">${esc(getUserNote(d.key))}</textarea>
          </div>
        </div>

        <div class="sheet-actions">
          ${d.videos.map((v, idx) => {
            const safeVidUrl = normalizeUrl(v.url);
            return safeVidUrl ? `<a class="${idx === 0 ? 'btn-primary' : 'btn-secondary'}" href="${esc(safeVidUrl)}" target="_blank" rel="noopener noreferrer">▶ ${esc(v.label)}</a>` : '';
          }).join('')}
          ${normalizeUrl(d.externalUrl) ? `<a class="btn-secondary" href="${esc(normalizeUrl(d.externalUrl))}" target="_blank" rel="noopener noreferrer">${esc(d.externalLabel)}</a>` : ''}
          ${normalizeUrl(d.libLink) ? `<a class="btn-secondary" href="${esc(normalizeUrl(d.libLink))}" target="_blank" rel="noopener noreferrer">Открыть в ${esc(d.libLabel)}</a>` : ''}
        </div>

        ${renderWatchBoxHTML(d, mediaType, isRead)}

        <ul class="facts-grid">
          ${facts.map(([k, v]) => `<li><span class="fact-k">${esc(k)}</span><span class="fact-v">${esc(v)}</span></li>`).join('')}
        </ul>

        ${d.genres.length ? `
          <ul class="genre-chips">
            ${d.genres.map(g => `<li><button type="button" class="genre-chip" data-pick-genre="${esc(g.id)}" data-pick-source="${esc(d.source)}" data-pick-media="${esc(mediaType)}">${esc(g.ru)}</button></li>`).join('')}
          </ul>` : ''}

        <div class="synopsis">${d.descriptionHtml || 'Описание пока не добавлено.'}</div>
      </div>
    </div>

    ${d.related?.length ? `<section class="section-block"><h4>Связанные тайтлы и адаптации</h4><div class="relation-groups">
      ${[
        ['Аниме', d.related.filter(r => (r.mediaType || 'anime') === 'anime')],
        ['Манга', d.related.filter(r => r.mediaType === 'manga')],
        ['Манхва', d.related.filter(r => r.mediaType === 'manhwa')],
        ['Маньхуа', d.related.filter(r => r.mediaType === 'manhua')],
        ['Ранобэ', d.related.filter(r => r.mediaType === 'ranobe')],
      ].filter(([, items]) => items.length).map(([label, items]) =>
        `<details open><summary>${label} (${items.length})</summary><ul class="related-grid">
          ${items.map(r => `
            <li>
              <button type="button" class="rel-card" data-open-rel="${esc(r.source)}:${esc(r.id)}" data-rel-media="${esc(r.mediaType || 'anime')}">
                <img src="${esc(r.poster)}" alt="${esc(r.title)}" loading="lazy" decoding="async" data-image-fallback="poster">
                <span class="rel-info">
                  <span class="rel-kind">${esc(r.relationRu)}</span>
                  <span class="rel-title">${esc(r.title)}</span>
                  <span class="rel-meta">${esc([r.format, r.seasonRu, r.score ? `★ ${r.score.toFixed(1)}` : ''].filter(Boolean).join(' · '))}</span>
                </span>
              </button>
            </li>`).join('')}
        </ul></details>`).join('')}
      </div></section>` : ''}

    ${d.screenshots?.length ? `
      <section class="section-block">
        <div class="section-head">
          <h4>Кадры из аниме (${d.screenshots.length})</h4>
        </div>
        <div class="shots-grid">
          ${d.screenshots.map((s, idx) => `
            <button type="button" class="shot-btn" data-shot-idx="${idx}" aria-label="Открыть кадр ${idx + 1} из ${d.screenshots.length}">
              <img src="${esc(s.x332Url || s.originalUrl)}" alt="Кадр ${idx + 1} из «${esc(d.title)}»" loading="lazy" decoding="async">
            </button>`).join('')}
        </div>
      </section>` : ''}

    ${d.characters?.length ? `
      <section class="section-block">
        <div class="section-head">
          <h4>Персонажи (${d.characters.length})</h4>
          ${extraCharsCount > 0 ? `<button type="button" class="link-btn" id="show-all-chars">Показать ещё ${extraCharsCount}</button>` : ''}
        </div>
        <input type="search" class="tl-char-input title-char-filter" id="title-character-filter" placeholder="Найти персонажа в этом тайтле" aria-label="Найти персонажа в этом тайтле"><ul class="chars-grid" id="chars-grid">${visibleChars.map(charCardHTML).join('')}</ul>
      </section>` : ''}
  `;
}

const EP_REV_CHUNK = 25;

export function renderEpisodeReviewsHTML(item, opts = {}) {
  const isRead = isReadMedia(item);
  const unitCap = isRead ? 'Глава' : 'Серия';
  const unitsGen = isRead ? 'глав' : 'серий';
  const entry = getListEntry(item?.key);
  const watchedEp = Math.max(0, Number(entry?.watchedEp ?? item?.watchedEp) || 0);
  const knownEp = Math.max(Number(item?.episodes) || 0, Number(item?.episodesAired) || 0);
  const stats = getEpisodeReviewStats(item?.key);
  const reviews = getEpisodeReviews(item?.key);
  const jumpEp = Math.max(0, Math.min(20000, Math.floor(Number(opts.jumpEp) || 0)));
  const rawTotal = (knownEp > 0 || watchedEp > 0 || stats.maxEp > 0 || jumpEp > 0)
    ? Math.max(knownEp, watchedEp, stats.maxEp, jumpEp)
    : 12;
  const totalCount = Math.max(1, Math.min(20000, rawTotal));
  const filter = opts.filter === 'rated' ? 'rated' : 'all';

  let epNumbers = [];
  let pageCount = 1;
  let page = 0;
  if (filter === 'rated') {
    epNumbers = Object.keys(reviews)
      .map(n => Number(n))
      .filter(n => Number.isFinite(n) && n >= 1)
      .sort((a, b) => a - b);
  } else {
    pageCount = Math.max(1, Math.ceil(totalCount / EP_REV_CHUNK));
    page = Math.max(0, Math.min(pageCount - 1, Math.floor(Number(opts.page) || 0)));
    const start = page * EP_REV_CHUNK + 1;
    const end = Math.min(totalCount, start + EP_REV_CHUNK - 1);
    for (let ep = start; ep <= end; ep++) epNumbers.push(ep);
  }

  const pageButtons = filter === 'all' && pageCount > 1
    ? `<div class="ep-rev-pages" role="tablist" aria-label="Диапазон ${unitsGen}">
        ${Array.from({ length: pageCount }, (_, p) => {
          const s = p * EP_REV_CHUNK + 1;
          const e = Math.min(totalCount, s + EP_REV_CHUNK - 1);
          return `<button type="button" class="ep-rev-page-btn${p === page ? ' is-active' : ''}" data-ep-rev-page="${p}" role="tab" aria-selected="${p === page}">${s}–${e}</button>`;
        }).join('')}
      </div>`
    : '';

  const rowsHtml = epNumbers.length
    ? epNumbers.map(ep => {
        const rec = reviews[String(ep)] || null;
        const sc = rec?.score || 0;
        const note = rec?.note || '';
        const scoreOptions = Array.from({ length: 10 }, (_, i) => 10 - i)
          .map(n => `<option value="${n}"${sc === n ? ' selected' : ''}>${n}</option>`).join('');
        return `
          <div class="ep-rev-row${rec ? ' is-reviewed' : ''}${ep === watchedEp ? ' is-current' : ''}" data-ep-rev-row="${ep}">
            <div class="ep-rev-num">
              <span>${unitCap} ${ep}</span>
              ${ep === watchedEp ? `<span class="ep-rev-cur-dot" title="Текущий прогресс"></span>` : ''}
            </div>
            <div class="select-wrap ep-rev-score-wrap">
              <select class="ep-rev-score" data-ep-rev-score="${ep}" aria-label="Оценка для ${isRead ? 'главы' : 'серии'} ${ep}">
                <option value="0">Оценка</option>
                ${scoreOptions}
              </select>
            </div>
            <textarea class="ep-rev-note" rows="1" maxlength="500" data-ep-rev-note="${ep}" placeholder="Комментарий или заметка…">${esc(note)}</textarea>
          </div>`;
      }).join('')
    : `<div class="ep-rev-empty">Пока нет оценок или комментариев. Выберите «Все», чтобы оценить нужную ${isRead ? 'главу' : 'серию'}.</div>`;

  return `
    <div class="ep-rev-head">
      <div class="ep-rev-summary" data-ep-rev-summary="1">
        <span class="ep-rev-stat">Оценено: <strong data-ep-rev-rated>${stats.ratedCount}</strong></span>
        <span class="ep-rev-stat">Средняя: <strong data-ep-rev-avg>${stats.avgScore ? `★ ${stats.avgScore}` : '—'}</strong></span>
        <span class="ep-rev-stat">Записей: <strong data-ep-rev-total>${stats.count}</strong></span>
      </div>
      <div class="ep-rev-controls">
        <div class="ep-rev-filter-group" role="group" aria-label="Фильтр записей">
          <button type="button" class="ep-rev-filter-btn${filter === 'all' ? ' is-active' : ''}" data-ep-rev-filter="all">Все (${totalCount})</button>
          <button type="button" class="ep-rev-filter-btn${filter === 'rated' ? ' is-active' : ''}" data-ep-rev-filter="rated">С оценкой / отзывом (${stats.count})</button>
        </div>
        <div class="ep-rev-jump">
          <input type="text" inputmode="numeric" pattern="[0-9]*" class="ep-rev-jump-input" placeholder="№" aria-label="Номер ${isRead ? 'главы' : 'серии'}">
          <button type="button" class="mini-pill-btn ep-rev-jump-btn">Перейти</button>
        </div>
      </div>
    </div>
    ${pageButtons}
    <div class="ep-rev-list">${rowsHtml}</div>
  `;
}
