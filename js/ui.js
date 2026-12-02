import {
  PLACEHOLDER_SVG, LIST_STATUSES, LIST_STATUS_MAP,
} from './constants.js?v=10';
import {
  esc, scoreClass, formatCountdown, formatLocalTime, formatDayMonth,
  weekdayMon, WEEKDAYS_RU,
} from './utils.js?v=10';
import { getListEntry } from './storage.js?v=10';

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

export function cardHTML(item, showListControls = false, activeSource = 'shiki') {
  const entry = getListEntry(item.key);
  const st = entry?.listStatus || '';
  const stInfo = st ? LIST_STATUS_MAP[st] : null;

  const displayTitle = showListControls
    ? (activeSource === 'anilist'
      ? (item.titleEn || item.origTitle || item.title)
      : (item.titleRu || item.title))
    : item.title;

  const openSource = showListControls ? activeSource : item.source;
  const openId = showListControls
    ? (activeSource === 'shiki' ? (item.shikiId || item.malId || item.id) : (item.alId || item.malId || item.id))
    : item.id;
  const openByMal = Boolean(showListControls && activeSource === 'anilist' && !item.alId && (item.malId || item.shikiId));

  const epBadge = item.status === 'ongoing' || item.status === 'RELEASING'
    ? (item.episodesAired ? `Вышло ${item.episodesAired}${item.episodes ? ` из ${item.episodes}` : ''} эп.` : 'Онгоинг')
    : (item.episodes ? `${item.episodes} эп.` : item.statusRu);

  const meta = [item.format, item.seasonRu].filter(Boolean).join(' · ');
  const genresStr = (item.genres || []).map(g => g.ru).slice(0, 3).join(' • ');

  const isAnnounced = item.status === 'anons' || item.status === 'NOT_YET_RELEASED';

  const progressBar = showListControls && entry ? (
    isAnnounced
      ? `<div class="card-progress">
          <div class="prog-info">
            <span class="prog-ep">Анонс (серий ещё нет)</span>
            ${entry.userScore ? `<span class="prog-rate">Оценка: ★ ${entry.userScore}</span>` : ''}
          </div>
          <div class="prog-btns">
            <button class="card-remove-btn" type="button" data-remove-list="${esc(item.key)}" title="Убрать из списка" aria-label="Убрать из списка">✕</button>
          </div>
        </div>`
      : `<div class="card-progress">
          <div class="prog-info">
            <span class="prog-ep">Серии: ${entry.watchedEp || 0}${entry.episodes ? ` / ${entry.episodes}` : ''}</span>
            ${entry.userScore ? `<span class="prog-rate">Оценка: ★ ${entry.userScore}</span>` : ''}
          </div>
          <div class="prog-btns">
            <button class="mini-btn" type="button" data-ep-delta="-1" data-key="${esc(item.key)}" aria-label="Уменьшить серию">−</button>
            <button class="mini-btn" type="button" data-ep-delta="1" data-key="${esc(item.key)}" aria-label="Прибавить серию">+</button>
            <button class="card-remove-btn" type="button" data-remove-list="${esc(item.key)}" title="Убрать из списка" aria-label="Убрать из списка">✕</button>
          </div>
        </div>`
  ) : '';

  return `<li>
    <article class="card">
      <button class="list-quick-btn ${st ? `st-${esc(st)}` : ''}" type="button"
        data-quick-list="${esc(item.key)}"
        title="${stInfo ? `В списке: ${stInfo.label} (нажмите, чтобы открыть настройки)` : 'Быстро добавить в «В планах»'}">
        ${stInfo ? esc(stInfo.short) : '+ В список'}
      </button>
      <button class="card-open" type="button" data-source="${esc(openSource)}" data-id="${esc(openId)}" ${openByMal ? 'data-by-mal="1"' : ''} aria-label="Подробнее: ${esc(displayTitle)}">
        <span class="poster-wrap">
          <img class="poster" src="${esc(item.poster)}" alt="Постер «${esc(displayTitle)}»" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
          <span class="poster-grad" aria-hidden="true"></span>
          ${item.score ? `<span class="badge-score ${scoreClass(item.score)}">★ ${item.score.toFixed(1)}</span>` : ''}
          ${epBadge ? `<span class="badge-ep">${esc(epBadge)}</span>` : ''}
        </span>
        <span class="card-body">
          <span class="card-title">${esc(displayTitle)}</span>
          <span class="card-meta">${esc(meta || item.statusRu)}</span>
          ${genresStr ? `<span class="card-genres">${esc(genresStr)}</span>` : ''}
        </span>
      </button>
      ${progressBar}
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
                <img src="${esc(item.poster)}" alt="${esc(item.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
                <span class="sched-info">
                  <span class="sched-time">${esc(time)} · ${esc(dm)} · Серия ${nextNum}</span>
                  <span class="sched-title">${esc(item.title)}</span>
                  <span class="sched-meta">
                    ${item.score ? `★ ${item.score.toFixed(1)} · ` : ''}${esc(item.format || 'Онгоинг')}${item.episodes ? ` (${item.episodesAired || 0}/${item.episodes})` : ''}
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
  const poster = preview?.poster || PLACEHOLDER_SVG;
  return `
    <div class="sheet-main">
      <img class="sheet-poster" src="${esc(poster)}" alt="${esc(title)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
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
      <img src="${esc(c.image)}" alt="${esc(c.name)}" decoding="async" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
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

const CARD_SIZES = [
  { id: 'compact', label: 'Компактные' },
  { id: 'normal',  label: 'Обычные' },
  { id: 'large',   label: 'Крупные' },
];

export function renderAvatarInner(profile, user) {
  const av = profile?.avatar || '';
  if (/^(https?:\/\/|data:image\/)/i.test(av)) return `<img src="${esc(av)}" alt="">`;
  if (user?.photoURL) return `<img src="${esc(user.photoURL)}" alt="">`;
  return esc(((profile?.nickname || user?.displayName || user?.email || 'А')[0] || 'А').toUpperCase());
}

function renderPersonalizationSection(profile, user) {
  const curAccent = profile?.accent || 'indigo';
  const curDensity = profile?.density || 'normal';
  const hasPhoto = /^(https?:\/\/|data:image\/)/i.test(profile?.avatar || '');
  return `
    <div class="pers-section">
      <span class="pers-label">Аватар профиля</span>
      <div class="avatar-upload-box">
        <label class="avatar-pick-circle" title="Выбрать фото с устройства">
          ${renderAvatarInner(profile, user)}
          <span class="avatar-cam-badge" aria-hidden="true">📷</span>
          <input type="file" id="pers-avatar-file" accept="image/*" hidden>
        </label>
        <div class="avatar-upload-actions">
          <label class="btn-secondary avatar-file-btn">
            📁 Выбрать с устройства
            <input type="file" id="pers-avatar-file-2" accept="image/*" hidden>
          </label>
          ${hasPhoto ? '<button type="button" class="remove-list-btn" id="pers-avatar-clear" style="margin-left:0">Удалить фото</button>' : ''}
          <span class="avatar-hint">Также можно поставить любого персонажа через его карточку.</span>
        </div>
      </div>
    </div>

    <div class="pers-section">
      <span class="pers-label">Цветовая тема интерфейса</span>
      <div class="accent-cards-grid">
        ${ACCENT_THEMES.map(a => `
          <button type="button" class="accent-card-btn ${curAccent === a.id ? 'active' : ''}" data-accent="${a.id}">
            <span class="accent-dot" style="background:${a.grad}"></span>
            <span>${esc(a.name)}</span>
          </button>`).join('')}
      </div>
    </div>

    <div class="pers-section">
      <span class="pers-label">Размер карточек каталога</span>
      <div class="density-row">
        ${CARD_SIZES.map(sz => `
          <button type="button" class="density-btn ${curDensity === sz.id ? 'active' : ''}" data-density="${sz.id}">${esc(sz.label)}</button>`).join('')}
      </div>
    </div>

    <div class="pers-section">
      <span class="pers-label">Никнейм и статус</span>
      <div class="auth-form">
        <input type="text" id="pers-nick" maxlength="28" placeholder="Ваш никнейм" value="${esc(profile?.nickname || '')}">
        <input type="text" id="pers-bio" maxlength="70" placeholder="Короткий статус (например: Люблю фэнтези)" value="${esc(profile?.bio || '')}">
        <button type="button" class="btn-primary" id="pers-save">Сохранить профиль</button>
      </div>
    </div>`;
}

export function renderAuthModalHTML(authState, tab = 'login', stats = { count: 0, eps: 0, avg: 0 }, profile = {}) {
  const statsHTML = `
    <div class="stats-strip">
      <div class="stat-cell"><span class="stat-num">${stats.count}</span><span class="stat-lbl">Тайтлов</span></div>
      <div class="stat-cell"><span class="stat-num">${stats.eps}</span><span class="stat-lbl">Серий</span></div>
      <div class="stat-cell"><span class="stat-num">${stats.avg ? `★ ${stats.avg}` : '—'}</span><span class="stat-lbl">Ср. оценка</span></div>
    </div>`;

  if (authState.user) {
    const u = authState.user;
    const displayName = profile?.nickname || u.displayName || u.email?.split('@')[0] || 'Пользователь';
    const syncText = authState.sync === 'syncing' ? 'Синхронизация…'
      : authState.sync === 'error' ? `Ошибка синхронизации: ${authState.error || ''}`
      : 'Профиль и списки синхронизированы ☁';
    const isPers = tab === 'personalize';
    return `
      <h3 id="auth-title">Ваш аккаунт</h3>
      <p class="auth-sub">${esc(syncText)}</p>
      <div class="auth-profile-card">
        <div class="auth-big-avatar">${renderAvatarInner(profile, u)}</div>
        <div style="min-width:0">
          <div style="font-weight:800;font-size:16px">${esc(displayName)}</div>
          <div style="font-size:12px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis">${esc(u.email)}</div>
          ${profile?.bio ? `<div style="font-size:12px;color:var(--accent);margin-top:3px">${esc(profile.bio)}</div>` : ''}
        </div>
      </div>

      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab ${!isPers ? 'active' : ''}" data-auth-tab="profile">Профиль</button>
        <button type="button" class="auth-tab ${isPers ? 'active' : ''}" data-auth-tab="personalize">Персонализация</button>
      </div>

      ${isPers
        ? renderPersonalizationSection(profile, u)
        : `${statsHTML}
           <div style="display:flex;gap:10px;flex-wrap:wrap">
             <button class="btn-primary" type="button" id="auth-sync-now" style="flex:1">↻ Синхронизировать</button>
             <button class="btn-secondary" type="button" id="auth-logout">Выйти</button>
           </div>`}
    `;
  }

  const isReg = tab === 'register';
  const isPers = tab === 'personalize';
  return `
    <h3 id="auth-title">${isPers ? 'Персонализация' : isReg ? 'Регистрация' : 'Вход в аккаунт'}</h3>
    <p class="auth-sub">${isPers ? 'Настройте аватар, тему и размер карточек — после входа всё синхронизируется в облаке.' : 'Списки, оценки и персонализация автоматически сохраняются в облаке на всех устройствах.'}</p>
    <div class="auth-tabs" style="grid-template-columns:1fr 1fr 1fr" role="tablist">
      <button type="button" class="auth-tab ${tab === 'login' ? 'active' : ''}" data-auth-tab="login">Вход</button>
      <button type="button" class="auth-tab ${isReg ? 'active' : ''}" data-auth-tab="register">Регистрация</button>
      <button type="button" class="auth-tab ${isPers ? 'active' : ''}" data-auth-tab="personalize">Стиль</button>
    </div>
    ${isPers ? renderPersonalizationSection(profile, null) : `
      <div class="auth-error" id="auth-error" hidden></div>
      <form class="auth-form" id="auth-form">
        ${isReg ? '<input type="text" id="auth-name" placeholder="Ваше имя или ник" autocomplete="nickname">' : ''}
        <input type="email" id="auth-email" placeholder="Электронная почта" required autocomplete="email">
        <input type="password" id="auth-pass" placeholder="Пароль (минимум 6 символов)" required minlength="6" autocomplete="${isReg ? 'new-password' : 'current-password'}">
        <button class="btn-primary" type="submit" id="auth-submit">${isReg ? 'Создать аккаунт' : 'Войти'}</button>
      </form>
      <div class="auth-divider">или</div>
      <button class="btn-secondary" type="button" id="auth-google" style="width:100%">Войти через Google</button>
    `}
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
        <img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
        <span class="char-name">${esc(c.name)}</span>
        <span class="char-role ${c.roleRaw === 'Main' ? 'main' : ''}">${esc(c.roleRu)}${c.cv ? ` · ${esc(c.cv)}` : ''}</span>
      </button>
    </li>`;
}

export function renderCharacterSkeleton(preview) {
  return `
    <div class="char-layout">
      <img class="char-portrait" src="${esc(preview?.image || PLACEHOLDER_SVG)}" alt="${esc(preview?.name || 'Персонаж')}" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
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

export function renderCharacterFull(ch, roleText = '') {
  return `
    <div class="char-layout">
      <img class="char-portrait" src="${esc(ch.image)}" alt="${esc(ch.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
      <div class="char-info">
        <h3 id="c-title">${esc(ch.name)}</h3>
        ${ch.altNames?.length ? `<p class="orig-names">${esc(ch.altNames.join(' · '))}</p>` : ''}
        ${roleText ? `<span class="char-role-pill">${esc(roleText)}</span>` : ''}
        <div class="char-desc">${ch.descriptionHtml || 'Описание персонажа пока не добавлено.'}</div>
        <div class="char-actions-row">
          ${ch.image && /^https?:\/\//i.test(ch.image) ? `<button type="button" class="btn-primary" data-set-char-avatar="${esc(ch.image)}">✨ Поставить на аватар</button>` : ''}
          ${ch.externalUrl ? `<a class="btn-secondary" href="${esc(ch.externalUrl)}" target="_blank" rel="noopener noreferrer">${esc(ch.externalLabel)}</a>` : ''}
        </div>
      </div>
    </div>`;
}

export function renderModalFull(d) {
  const entry = getListEntry(d.key);
  const listStatus = entry?.listStatus || '';
  const watchedEp = entry?.watchedEp || 0;
  const userScore = entry?.userScore || 0;

  const countdown = formatCountdown(d.nextEpisodeAt);
  const epValue = d.status === 'ongoing' || d.status === 'RELEASING'
    ? (d.episodesAired ? `${d.episodesAired}${d.episodes ? ` из ${d.episodes}` : ''}` : (d.episodes || '—'))
    : (d.episodes || '—');

  const facts = [
    ['Оценка', d.score ? `★ ${d.score.toFixed(1)} / 10` : null],
    ['Формат', d.format],
    ['Статус', d.statusRu],
    ['Эпизоды', epValue !== '—' ? epValue : null],
    ['Длительность', d.duration ? `${d.duration} мин.` : null],
    ['Премьера', d.airedRu],
    ['Сезон', d.seasonRu],
    ['Студия', d.studios.length ? d.studios.join(', ') : null],
    ['Возраст', d.ratingRu],
  ].filter(([, v]) => v);

  const visibleChars = d.characters.slice(0, 12);
  const extraCharsCount = Math.max(0, d.characters.length - 12);

  const isAnnounced = d.status === 'anons' || d.status === 'NOT_YET_RELEASED';
  const showEpControls = Boolean(listStatus && !isAnnounced);

  const scoreOpts = Array.from({ length: 10 }, (_, i) => 10 - i)
    .map(n => `<option value="${n}" ${userScore === n ? 'selected' : ''}>${n}</option>`).join('');

  return `
    <div class="sheet-main">
      <img class="sheet-poster" src="${esc(d.posterLarge)}" alt="Постер «${esc(d.title)}»" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
      <div class="sheet-head">
        <h3 id="m-title">${esc(d.title)}</h3>
        ${d.altTitles.length ? `<p class="orig-names">${esc(d.altTitles.join(' · '))}</p>` : ''}
        ${countdown ? `<div class="next-ep-pill">⏱ ${esc(countdown)}</div>` : ''}

        <div class="tracker-box" id="tracker-box">
          <div class="tracker-row">
            <select id="m-list-status" aria-label="Статус в вашем списке">
              <option value="">+ Добавить в список</option>
              ${LIST_STATUSES.map(s => `<option value="${s.id}" ${listStatus === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>

            <div class="ep-stepper" id="m-ep-wrap" title="Сколько серий вы уже посмотрели" ${showEpControls ? '' : 'hidden'}>
              <span>Серии:</span>
              <button type="button" class="mini-btn" id="m-ep-dec" aria-label="Минус серия">−</button>
              <input type="text" inputmode="numeric" pattern="[0-9]*" id="m-ep-input" value="${watchedEp}" aria-label="Сколько серий вы уже посмотрели">
              ${d.episodes ? `<span>/ ${d.episodes}</span>` : ''}
              <button type="button" class="mini-btn" id="m-ep-inc" aria-label="Плюс серия">+</button>
            </div>

            <select id="m-user-score" aria-label="Ваша личная оценка" ${listStatus ? '' : 'hidden'}>
              <option value="0">Оценка</option>
              ${scoreOpts}
            </select>

            <button type="button" class="remove-list-btn" id="m-remove-list" ${listStatus ? '' : 'hidden'}>✕ Убрать из списка</button>
          </div>
          <div class="tracker-hint" id="m-tracker-hint" ${showEpControls ? '' : 'hidden'}>
            «Серии» — ваш личный счётчик: сколько серий этого аниме вы уже посмотрели.
          </div>
        </div>

        <div class="sheet-actions">
          ${d.videos.map((v, idx) =>
            `<a class="${idx === 0 ? 'btn-primary' : 'btn-secondary'}" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">▶ ${esc(v.label)}</a>`
          ).join('')}
          <a class="btn-secondary" href="${esc(d.externalUrl)}" target="_blank" rel="noopener noreferrer">${esc(d.externalLabel)}</a>
        </div>

        <ul class="facts-grid">
          ${facts.map(([k, v]) => `<li><span class="fact-k">${esc(k)}</span><span class="fact-v">${esc(v)}</span></li>`).join('')}
        </ul>

        ${d.genres.length ? `
          <ul class="genre-chips">
            ${d.genres.map(g => `<li><button type="button" class="genre-chip" data-pick-genre="${esc(g.id)}" data-pick-source="${esc(d.source)}">${esc(g.ru)}</button></li>`).join('')}
          </ul>` : ''}

        <div class="synopsis">${d.descriptionHtml || 'Описание пока не добавлено.'}</div>
      </div>
    </div>

    ${d.related?.length ? `
      <section class="section-block">
        <div class="section-head"><h4>Связанные тайтлы и порядок просмотра (${d.related.length})</h4></div>
        <ul class="related-grid">
          ${d.related.map(r => `
            <li>
              <button type="button" class="rel-card" data-open-rel="${esc(r.source)}:${esc(r.id)}">
                <img src="${esc(r.poster)}" alt="${esc(r.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'">
                <span class="rel-info">
                  <span class="rel-kind">${esc(r.relationRu)}</span>
                  <span class="rel-title">${esc(r.title)}</span>
                  <span class="rel-meta">${[r.format, r.seasonRu, r.score ? `★ ${r.score.toFixed(1)}` : ''].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>`).join('')}
        </ul>
      </section>` : ''}

    ${d.screenshots?.length ? `
      <section class="section-block">
        <div class="section-head">
          <h4>Кадры из аниме (${d.screenshots.length})</h4>
          <span class="section-hint">Откройте кадр, чтобы листать галерею</span>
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
        <ul class="chars-grid" id="chars-grid">${visibleChars.map(charCardHTML).join('')}</ul>
      </section>` : ''}
  `;
}
