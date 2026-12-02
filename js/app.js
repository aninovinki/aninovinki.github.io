import {
  GENRES, VIEWS, LIST_STATUSES, LIST_STATUS_MAP, PLACEHOLDER_SVG, buildSeasonOptions,
} from './constants.js';
import { esc } from './utils.js';
import {
  userList, getListEntry, setListEntry, exportListJSON, importListFile,
  getSavedTheme, saveTheme, getSavedSource, saveSource,
} from './storage.js';
import {
  cardIndex, fetchCatalogPage, fetchSchedule, fetchRandomAnime, fetchAnimeDetail, fetchCharacterDetail,
} from './api.js';
import {
  renderSkeletons, cardHTML, renderScheduleHTML, renderModalSkeleton, renderModalFull,
  charCardHTML, renderCharacterSkeleton, renderCharacterFull,
} from './ui.js';

// --- Состояние приложения ---
const state = {
  source: getSavedSource(),
  view: 'ongoing',
  listTab: 'all',
  page: 1,
  search: '',
  genre: '',
  kind: '',
  season: '',
  minScore: '',
  sort: 'default',
  hasNext: false,
};

let customGenre = null;
let listController = null;
let modalController = null;
let charController = null;
let activeDetail = null;
let modalHistory = [];
let lastFocus = null;
let toastTimer = null;
let suppressHashSync = false;
let lbShots = [];
let lbIndex = 0;

// --- DOM ---
const $tabs = document.getElementById('tabs');
const $grid = document.getElementById('grid');
const $schedule = document.getElementById('schedule-wrap');
const $head = document.getElementById('head');
const $headSub = document.getElementById('head-sub');
const $filtersControls = document.getElementById('filters-controls');
const $filterToggle = document.getElementById('filter-toggle');
const $filterCount = document.getElementById('filter-count');
const $filtersPanel = document.getElementById('filters-panel');
const $mylistBar = document.getElementById('mylist-bar');
const $listSubtabs = document.getElementById('list-subtabs');
const $fGenre = document.getElementById('f-genre');
const $fKind = document.getElementById('f-kind');
const $fSeason = document.getElementById('f-season');
const $fScoreStars = document.getElementById('f-score-stars');
const $starsRow = document.getElementById('stars-row');
const $starValueLabel = document.getElementById('star-value-label');
const $fSort = document.getElementById('f-sort');
const $fReset = document.getElementById('f-reset');
const $q = document.getElementById('q');
const $qClear = document.getElementById('search-clear');
const $qKbd = document.getElementById('search-kbd');
const $stateBox = document.getElementById('state-box');
const $stateTitle = document.getElementById('state-title');
const $stateText = document.getElementById('state-text');
const $stateActions = document.getElementById('state-actions');
const $moreWrap = document.getElementById('more-wrap');
const $more = document.getElementById('more');
const $notice = document.getElementById('notice-bar');
const $noticeText = document.getElementById('notice-text');
const $noticeAction = document.getElementById('notice-action');
const $sourceToggle = document.getElementById('source-toggle');
const $sourceDot = document.getElementById('source-dot');
const $sourceLabel = document.getElementById('source-label');
const $themeToggle = document.getElementById('theme-toggle');
const $themeIcon = document.getElementById('theme-icon');
const $randomBtn = document.getElementById('random-btn');
const $modal = document.getElementById('modal');
const $modalBack = document.getElementById('modal-back');
const $modalShare = document.getElementById('modal-share');
const $mBody = document.getElementById('m-body');
const $charModal = document.getElementById('char-modal');
const $cBody = document.getElementById('c-body');
const $lightbox = document.getElementById('lightbox');
const $lbImg = document.getElementById('lb-img');
const $lbCounter = document.getElementById('lb-counter');
const $lbPrev = document.getElementById('lb-prev');
const $lbNext = document.getElementById('lb-next');
const $toTop = document.getElementById('to-top');
const $toast = document.getElementById('toast');

function showToast(msg) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.hidden = true; }, 2600);
}

// --- Тема ---
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $themeIcon.textContent = theme === 'dark' ? '🌙' : '☀️';
  saveTheme(theme);
}
applyTheme(getSavedTheme());
$themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

// --- Звёздный выбор минимальной оценки (1..9 ★ или Любая) ---
function initStarPicker() {
  $starsRow.innerHTML = Array.from({ length: 9 }, (_, idx) => {
    const val = idx + 1;
    return `<button type="button" class="star-btn" data-score="${val}" role="radio" aria-checked="false" title="Оценка от ${val} ★ и выше">
      <span class="st-ic" aria-hidden="true">★</span><span>${val}</span>
    </button>`;
  }).join('');
}

function renderStarPicker(hoverVal = null) {
  const selected = Number(state.minScore) || 0;
  const activeVal = hoverVal ?? selected;
  const anyBtn = $fScoreStars.querySelector('.star-any-btn');
  if (anyBtn) {
    const isAny = selected === 0;
    anyBtn.classList.toggle('active', isAny);
    anyBtn.setAttribute('aria-checked', String(isAny));
  }
  $starsRow.querySelectorAll('.star-btn').forEach(btn => {
    const v = Number(btn.dataset.score);
    btn.classList.toggle('lit', activeVal > 0 && v <= activeVal);
    btn.classList.toggle('exact', selected > 0 && v === selected);
    btn.setAttribute('aria-checked', String(selected === v));
  });
  $starValueLabel.textContent = activeVal > 0 ? `От ${activeVal}.0 ★ и выше` : 'Любая';
}

function setFiltersOpen(open) {
  $filtersPanel.hidden = !open;
  $filterToggle.setAttribute('aria-expanded', String(open));
}

$filterToggle.addEventListener('click', () => {
  setFiltersOpen($filtersPanel.hidden);
});

$fScoreStars.addEventListener('click', e => {
  const btn = e.target.closest('[data-score]');
  if (!btn) return;
  const val = btn.dataset.score;
  // Повторный клик по выбранной звезде сбрасывает на «Любая»
  state.minScore = (val && state.minScore === val) ? '' : val;
  renderStarPicker();
  reloadCatalog();
});

$starsRow.addEventListener('mouseover', e => {
  const btn = e.target.closest('.star-btn');
  if (btn) renderStarPicker(Number(btn.dataset.score));
});
$starsRow.addEventListener('mouseleave', () => renderStarPicker());

// --- Заполнение сезонов и жанров ---
function populateSeasons() {
  const opts = buildSeasonOptions();
  $fSeason.innerHTML = '<option value="">Любой сезон</option>' + opts.map(o =>
    `<option value="${esc(o.value)}">${esc(o.label)}</option>`
  ).join('');
}

function populateGenres() {
  const list = state.source === 'shiki' ? GENRES : GENRES.filter(g => !g.shikiOnly);
  const current = state.genre;
  const options = list.map(g =>
    `<option value="${esc(state.source === 'shiki' ? g.id : g.al)}">${esc(g.ru)}</option>`
  );
  if (customGenre && customGenre.source === state.source && current === customGenre.id
      && !list.some(g => (state.source === 'shiki' ? g.id : g.al) === customGenre.id)) {
    options.push(`<option value="${esc(customGenre.id)}">${esc(customGenre.ru)}</option>`);
  }
  $fGenre.innerHTML = '<option value="">Все жанры</option>' + options.join('');
  $fGenre.value = current;
}

function renderSourceUI() {
  const isShiki = state.source === 'shiki';
  $sourceLabel.textContent = isShiki ? 'Shikimori RU' : 'AniList EN';
  $sourceDot.classList.toggle('alt', !isShiki);
  if (!isShiki && state.view !== 'mylist') {
    $notice.hidden = false;
    $noticeText.textContent = 'Активен резервный источник AniList: интерфейс и жанры на русском, но описания тайтлов приходят на английском.';
    $noticeAction.textContent = 'Вернуть Shikimori RU';
  } else {
    $notice.hidden = true;
  }
  populateGenres();
}

function setSource(src) {
  state.source = src;
  saveSource(src);
  state.genre = '';
  $fGenre.value = '';
  renderSourceUI();
  if (state.view !== 'mylist') reloadCatalog();
}

$sourceToggle.addEventListener('click', () => setSource(state.source === 'shiki' ? 'anilist' : 'shiki'));
$noticeAction.addEventListener('click', () => setSource('shiki'));

// --- URL хэш-роутинг (можно делиться ссылками!) ---
function syncHash(animeKey = null) {
  if (suppressHashSync) return;
  const p = new URLSearchParams();
  if (state.view !== 'ongoing') p.set('view', state.view);
  if (state.view === 'mylist' && state.listTab !== 'all') p.set('list', state.listTab);
  if (state.search) p.set('q', state.search);
  if (state.genre) p.set('genre', state.genre);
  if (state.kind) p.set('kind', state.kind);
  if (state.season) p.set('season', state.season);
  if (state.minScore) p.set('score', state.minScore);
  if (state.sort !== 'default') p.set('sort', state.sort);
  if (animeKey) p.set('anime', animeKey);
  const next = p.toString() ? '#' + p.toString() : '';
  if (location.hash !== next) {
    history.replaceState(null, '', next || location.pathname + location.search);
  }
}

function applyHashState() {
  const raw = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(raw);
  const view = p.get('view');
  state.view = view && VIEWS[view] ? view : 'ongoing';
  state.listTab = p.get('list') || 'all';
  state.search = p.get('q') || '';
  state.genre = p.get('genre') || '';
  state.kind = p.get('kind') || '';
  state.season = p.get('season') || '';
  state.minScore = p.get('score') || '';
  state.sort = p.get('sort') || 'default';

  $q.value = state.search;
  syncSearchUI();
  $fKind.value = state.kind;
  $fSeason.value = state.season;
  renderStarPicker();
  $fSort.value = state.sort;
  renderSourceUI();
  $fGenre.value = state.genre;

  const animeParam = p.get('anime');
  suppressHashSync = true;
  reloadCatalog(false);
  suppressHashSync = false;

  if (animeParam && animeParam.includes(':')) {
    const [src, id] = animeParam.split(':');
    if ((src === 'shiki' || src === 'anilist') && id) {
      openModal(src, id, false);
    }
  } else if (!$modal.hidden) {
    closeModal(false);
  }
}

window.addEventListener('hashchange', applyHashState);

// --- Вкладки и подвкладки ---
function renderTabs() {
  const totalSaved = Object.keys(userList).length;
  $tabs.innerHTML = Object.entries(VIEWS).map(([key, v]) => {
    const selected = !state.search && state.view === key;
    const badge = key === 'mylist' && totalSaved > 0 ? `<span class="tab-badge">${totalSaved}</span>` : '';
    return `<button class="tab" role="tab" type="button" data-view="${key}" aria-selected="${selected}">${esc(v.label)}${badge}</button>`;
  }).join('');
}

function renderListSubtabs() {
  const entries = Object.values(userList);
  const counts = { all: entries.length };
  for (const s of LIST_STATUSES) counts[s.id] = 0;
  for (const e of entries) counts[e.listStatus] = (counts[e.listStatus] || 0) + 1;

  const tabs = [{ id: 'all', label: 'Все' }, ...LIST_STATUSES];
  $listSubtabs.innerHTML = tabs.map(t => `
    <button class="subtab" role="tab" type="button" data-subtab="${t.id}" aria-selected="${state.listTab === t.id}">
      ${esc(t.label)} <span class="cnt">${counts[t.id] || 0}</span>
    </button>`).join('');
}

function updateHeading() {
  const isMyList = state.view === 'mylist' && !state.search;
  const isSchedule = state.view === 'schedule' && !state.search;
  const hideFilters = isMyList || isSchedule;

  $filtersControls.style.display = hideFilters ? 'none' : '';
  if (hideFilters) setFiltersOpen(false);
  $mylistBar.hidden = !isMyList;
  $grid.hidden = isSchedule;
  $schedule.hidden = !isSchedule;

  const activeCount = [
    state.genre,
    state.kind,
    state.season,
    state.minScore,
    state.sort !== 'default' ? state.sort : '',
  ].filter(Boolean).length;

  $filterCount.textContent = String(activeCount);
  $filterCount.hidden = activeCount === 0;
  $fReset.hidden = activeCount === 0;

  if (state.search) {
    $head.textContent = `Поиск: «${state.search}»`;
    $headSub.textContent = 'Результаты поиска по каталогу';
  } else {
    $head.textContent = VIEWS[state.view].label;
    $headSub.textContent = VIEWS[state.view].sub;
  }
  if (isMyList) renderListSubtabs();
}

function showState(title, text, actionsHtml = '') {
  $stateTitle.textContent = title;
  $stateText.textContent = text;
  $stateActions.innerHTML = actionsHtml;
  $stateBox.hidden = false;
}
function hideState() { $stateBox.hidden = true; }

// --- Рендер «Моих списков» ---
function renderMyList() {
  if (listController) listController.abort();
  $moreWrap.hidden = true;
  renderListSubtabs();

  const all = Object.values(userList).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const filtered = state.listTab === 'all' ? all : all.filter(it => it.listStatus === state.listTab);
  filtered.forEach(it => cardIndex.set(it.key, it));

  if (!filtered.length) {
    $grid.innerHTML = '';
    const emptyMsg = all.length === 0
      ? 'Добавляйте аниме кнопкой «+ В список» на карточке или внутри окна тайтла. Все статусы, серии и оценки сохраняются в браузере и экспортируются в JSON.'
      : 'В этой категории пока нет тайтлов.';
    showState(
      all.length === 0 ? 'Ваши списки пока пусты' : 'Здесь пока пусто',
      emptyMsg,
      '<button class="btn-primary" type="button" data-action="go-ongoing">Перейти к новинкам</button>'
    );
    return;
  }
  hideState();
  $grid.innerHTML = filtered.map(it => cardHTML(it, true)).join('');
}

// --- Рендер «Расписания» ---
async function renderScheduleView() {
  if (listController) listController.abort();
  listController = new AbortController();
  $moreWrap.hidden = true;
  hideState();
  $schedule.innerHTML = `<ul class="grid">${renderSkeletons(8)}</ul>`;

  try {
    const items = await fetchSchedule(state.source, listController.signal);
    items.forEach(it => cardIndex.set(it.key, it));
    if (!items.length) {
      $schedule.innerHTML = '';
      showState('Нет данных о ближайших сериях', 'Попробуйте переключить источник данных или повторить чуть позже.');
      return;
    }
    $schedule.innerHTML = renderScheduleHTML(items);
  } catch (err) {
    if (err.name === 'AbortError') return;
    $schedule.innerHTML = '';
    showState(
      'Не удалось загрузить расписание',
      err.message,
      '<button class="btn-primary" type="button" data-action="retry">Повторить</button>'
    );
  }
}

// --- Загрузка каталога ---
async function loadPage(append = false) {
  if (state.view === 'mylist' && !state.search) return renderMyList();
  if (state.view === 'schedule' && !state.search) return renderScheduleView();

  if (listController) listController.abort();
  listController = new AbortController();
  const { signal } = listController;

  hideState();
  if (!append) {
    $moreWrap.hidden = true;
    $grid.innerHTML = renderSkeletons(12);
  } else {
    $more.disabled = true;
    $more.textContent = 'Загрузка…';
  }

  try {
    const data = await fetchCatalogPage({
      source: state.source,
      view: state.view,
      page: state.page,
      search: state.search,
      genre: state.genre,
      kind: state.kind,
      season: state.season,
      minScore: state.minScore,
      sort: state.sort,
    }, signal);

    data.items.forEach(it => cardIndex.set(it.key, it));
    if (!append) $grid.innerHTML = '';
    if (data.items.length) {
      $grid.insertAdjacentHTML('beforeend', data.items.map(it => cardHTML(it, false)).join(''));
    } else if (!append) {
      showState(
        'Ничего не найдено',
        'Попробуйте изменить запрос или ослабить фильтры (жанр, сезон, минимальную оценку).',
        '<button class="btn-secondary" type="button" data-action="reset-all">Сбросить фильтры</button>'
      );
    }
    state.hasNext = data.hasNext;
    $moreWrap.hidden = !state.hasNext;
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (!append) $grid.innerHTML = '';
    $moreWrap.hidden = true;
    const altName = state.source === 'shiki' ? 'AniList (резерв)' : 'Shikimori RU';
    showState(
      'Не удалось загрузить каталог',
      `${err.message} При сбое сети можно переключиться на ${altName}.`,
      `<button class="btn-primary" type="button" data-action="retry">Повторить</button>
       <button class="btn-secondary" type="button" data-action="switch-source">Переключить на ${altName}</button>`
    );
  } finally {
    $more.disabled = false;
    $more.textContent = 'Загрузить ещё';
  }
}

function reloadCatalog(updateUrl = true) {
  state.page = 1;
  renderTabs();
  updateHeading();
  renderSourceUI();
  if (updateUrl) syncHash(activeDetail?.key || null);
  loadPage(false);
}

// --- Обновление всех бейджей списка на карточках ---
function refreshCardStatusUI(key) {
  const entry = getListEntry(key);
  const st = entry?.listStatus || '';
  const stInfo = st ? LIST_STATUS_MAP[st] : null;
  document.querySelectorAll(`[data-quick-list="${CSS.escape(key)}"]`).forEach(btn => {
    btn.className = `list-quick-btn ${st ? `st-${st}` : ''}`;
    btn.textContent = stInfo ? stInfo.short : '+ В список';
    btn.title = stInfo ? `В списке: ${stInfo.label}` : 'Быстро добавить в «В планах»';
  });
  renderTabs();
  if (state.view === 'mylist' && !state.search) renderMyList();
}

// --- Обработчики навигации и фильтров ---
$tabs.addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  state.search = '';
  $q.value = '';
  syncSearchUI();
  state.view = btn.dataset.view;
  reloadCatalog();
});

$listSubtabs.addEventListener('click', e => {
  const btn = e.target.closest('.subtab');
  if (!btn) return;
  state.listTab = btn.dataset.subtab;
  syncHash();
  renderMyList();
});

document.getElementById('brand-home').addEventListener('click', () => {
  resetAllFilters('ongoing');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

function resetAllFilters(nextView = state.view) {
  state.view = nextView;
  state.search = '';
  state.genre = '';
  state.kind = '';
  state.season = '';
  state.minScore = '';
  state.sort = 'default';
  $q.value = '';
  $fGenre.value = '';
  $fKind.value = '';
  $fSeason.value = '';
  renderStarPicker();
  $fSort.value = 'default';
  syncSearchUI();
  reloadCatalog();
}

function syncSearchUI() {
  const hasVal = $q.value.length > 0;
  $qClear.hidden = !hasVal;
  $qKbd.style.display = hasVal ? 'none' : '';
}

let searchTimer = null;
$q.addEventListener('input', () => {
  syncSearchUI();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.search = $q.value.trim();
    reloadCatalog();
  }, 360);
});

$qClear.addEventListener('click', () => {
  $q.value = '';
  state.search = '';
  syncSearchUI();
  reloadCatalog();
  $q.focus();
});

$fGenre.addEventListener('change', () => { state.genre = $fGenre.value; reloadCatalog(); });
$fKind.addEventListener('change', () => { state.kind = $fKind.value; reloadCatalog(); });
$fSeason.addEventListener('change', () => { state.season = $fSeason.value; reloadCatalog(); });
$fSort.addEventListener('change', () => { state.sort = $fSort.value; reloadCatalog(); });
$fReset.addEventListener('click', () => resetAllFilters(state.view));

$more.addEventListener('click', () => { state.page += 1; loadPage(true); });

$stateActions.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'retry') loadPage(state.page > 1);
  if (act === 'switch-source') setSource(state.source === 'shiki' ? 'anilist' : 'shiki');
  if (act === 'go-ongoing') { state.view = 'ongoing'; reloadCatalog(); }
  if (act === 'reset-all') resetAllFilters(state.view);
});

// --- Экспорт / Импорт списков (JSON) ---
document.getElementById('btn-export').addEventListener('click', () => {
  if (!Object.keys(userList).length) {
    showToast('Списки пусты — сначала добавьте хотя бы одно аниме.');
    return;
  }
  exportListJSON();
  showToast('Файл резервной копии JSON сохранён!');
});

document.getElementById('input-import').addEventListener('change', async e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const count = await importListFile(file);
    renderTabs();
    renderMyList();
    showToast(`Импортировано тайтлов: ${count}`);
  } catch (err) {
    showToast(`Ошибка импорта: ${err.message}`);
  }
});

// --- Случайное аниме ---
$randomBtn.addEventListener('click', async () => {
  $randomBtn.disabled = true;
  try {
    const item = await fetchRandomAnime({
      source: state.source,
      genre: state.genre,
      kind: state.kind,
      season: state.season,
      minScore: state.minScore,
    });
    cardIndex.set(item.key, item);
    modalHistory = [];
    openModal(item.source, item.id);
  } catch (err) {
    showToast(err.message);
  } finally {
    $randomBtn.disabled = false;
  }
});

// --- Клики по сетке и расписанию ---
$grid.addEventListener('click', e => {
  const removeBtn = e.target.closest('[data-remove-list]');
  if (removeBtn) {
    const key = removeBtn.dataset.removeList;
    const entry = getListEntry(key);
    if (!entry) return;
    setListEntry(entry, { listStatus: '' });
    refreshCardStatusUI(key);
    showToast(`«${entry.title}» убрано из списков`);
    return;
  }
  const epBtn = e.target.closest('[data-ep-delta]');
  if (epBtn) {
    const key = epBtn.dataset.key;
    const entry = getListEntry(key);
    if (!entry) return;
    const delta = Number(epBtn.dataset.epDelta);
    setListEntry(entry, { watchedEp: (entry.watchedEp || 0) + delta });
    refreshCardStatusUI(key);
    return;
  }
  const quickBtn = e.target.closest('[data-quick-list]');
  if (quickBtn) {
    const key = quickBtn.dataset.quickList;
    const existing = getListEntry(key);
    const item = cardIndex.get(key) || existing;
    if (!item) return;
    if (!existing) {
      setListEntry(item, { listStatus: 'planned' });
      refreshCardStatusUI(key);
      showToast(`«${item.title}» добавлено в «В планах»`);
    } else {
      modalHistory = [];
      openModal(item.source, item.id);
    }
    return;
  }
  const cardBtn = e.target.closest('.card-open');
  if (cardBtn) {
    modalHistory = [];
    openModal(cardBtn.dataset.source, cardBtn.dataset.id);
  }
});

$schedule.addEventListener('click', e => {
  const btn = e.target.closest('.sched-item');
  if (btn) {
    modalHistory = [];
    openModal(btn.dataset.source, btn.dataset.id);
  }
});

// --- Модальное окно и переходы по связанным тайтлам ---
function updateModalBackBtn() {
  $modalBack.hidden = modalHistory.length === 0;
}

async function openModal(source, id, updateUrl = true) {
  if (modalController) modalController.abort();
  modalController = new AbortController();

  if ($modal.hidden) lastFocus = document.activeElement;
  const key = `${source}:${id}`;
  const preview = cardIndex.get(key) || getListEntry(key) || null;
  activeDetail = null;

  updateModalBackBtn();
  $mBody.innerHTML = renderModalSkeleton(preview);
  $modal.hidden = false;
  $modal.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  if (updateUrl) syncHash(key);

  try {
    const detail = await fetchAnimeDetail(source, id, modalController.signal);
    activeDetail = detail;
    cardIndex.set(detail.key, detail);
    $mBody.innerHTML = renderModalFull(detail);
    wireModalTracker(detail);
  } catch (err) {
    if (err.name === 'AbortError') return;
    $mBody.innerHTML = `
      <div class="state-box" style="padding:56px 24px">
        <h3>Не удалось загрузить подробности</h3>
        <p>${esc(err.message)}</p>
        <button class="btn-primary" type="button" id="retry-modal">Повторить</button>
      </div>`;
    document.getElementById('retry-modal')?.addEventListener('click', () => openModal(source, id, updateUrl));
  }
}

function wireModalTracker(detail) {
  const $statusSel = document.getElementById('m-list-status');
  const $epWrap = document.getElementById('m-ep-wrap');
  const $epInput = document.getElementById('m-ep-input');
  const $epDec = document.getElementById('m-ep-dec');
  const $epInc = document.getElementById('m-ep-inc');
  const $scoreSel = document.getElementById('m-user-score');
  const $removeBtn = document.getElementById('m-remove-list');
  const $hint = document.getElementById('m-tracker-hint');
  if (!$statusSel) return;

  const parseEp = v => Math.max(0, parseInt(String(v).replace(/\D+/g, ''), 10) || 0);

  const syncTrackerUI = entry => {
    const inList = Boolean(entry);
    $epWrap.hidden = !inList;
    $scoreSel.hidden = !inList;
    $removeBtn.hidden = !inList;
    if ($hint) $hint.hidden = !inList;
    if (entry) {
      $statusSel.value = entry.listStatus;
      $epInput.value = entry.watchedEp || 0;
      $scoreSel.value = String(entry.userScore || 0);
    } else {
      $statusSel.value = '';
      $epInput.value = 0;
      $scoreSel.value = '0';
    }
    refreshCardStatusUI(detail.key);
  };

  $statusSel.addEventListener('change', () => {
    const next = setListEntry(detail, { listStatus: $statusSel.value });
    syncTrackerUI(next);
    showToast(next ? `Статус: ${LIST_STATUS_MAP[next.listStatus].label}` : 'Убрано из списков');
  });

  $removeBtn.addEventListener('click', () => {
    setListEntry(detail, { listStatus: '' });
    syncTrackerUI(null);
    showToast('Убрано из списков');
  });

  $epDec.addEventListener('click', () => {
    const cur = parseEp($epInput.value);
    const next = setListEntry(detail, { watchedEp: Math.max(0, cur - 1) });
    syncTrackerUI(next);
  });

  $epInc.addEventListener('click', () => {
    const cur = parseEp($epInput.value);
    const next = setListEntry(detail, { watchedEp: cur + 1 });
    syncTrackerUI(next);
  });

  $epInput.addEventListener('change', () => {
    const val = parseEp($epInput.value);
    const next = setListEntry(detail, { watchedEp: val });
    syncTrackerUI(next);
  });

  $scoreSel.addEventListener('change', () => {
    const next = setListEntry(detail, { userScore: Number($scoreSel.value) || 0 });
    syncTrackerUI(next);
  });
}

function closeModal(updateUrl = true) {
  closeCharacterModal();
  closeLightbox();
  if (modalController) modalController.abort();
  $modal.hidden = true;
  $mBody.innerHTML = '';
  activeDetail = null;
  modalHistory = [];
  document.body.style.overflow = '';
  if (updateUrl) syncHash(null);
  lastFocus?.focus();
}

// --- Карточка персонажа ---
async function openCharacterModal(source, id, preview) {
  if (charController) charController.abort();
  charController = new AbortController();

  $cBody.innerHTML = renderCharacterSkeleton(preview);
  $charModal.hidden = false;
  document.getElementById('char-close').focus();

  try {
    const ch = await fetchCharacterDetail(source, id, charController.signal);
    $cBody.innerHTML = renderCharacterFull(ch, preview?.role || '');
  } catch (err) {
    if (err.name === 'AbortError') return;
    $cBody.innerHTML = `
      <div class="state-box" style="padding:36px 16px">
        <h3>Не удалось загрузить персонажа</h3>
        <p>${esc(err.message)}</p>
        <button class="btn-primary" type="button" id="retry-char">Повторить</button>
      </div>`;
    document.getElementById('retry-char')?.addEventListener('click', () => openCharacterModal(source, id, preview));
  }
}

function closeCharacterModal() {
  if (charController) charController.abort();
  $charModal.hidden = true;
  $cBody.innerHTML = '';
}

document.getElementById('char-close').addEventListener('click', closeCharacterModal);
$charModal.addEventListener('click', e => { if (e.target === $charModal) closeCharacterModal(); });

// --- Галерея кадров с перелистыванием ---
function showLightboxSlide(idx) {
  if (!lbShots.length) return;
  lbIndex = (idx + lbShots.length) % lbShots.length;
  const shot = lbShots[lbIndex];
  $lbImg.src = shot.originalUrl || shot.x332Url;
  $lbCounter.textContent = lbShots.length > 1
    ? `${lbIndex + 1} / ${lbShots.length} · ← / → для перелистывания`
    : '1 / 1';
  $lbPrev.hidden = lbShots.length <= 1;
  $lbNext.hidden = lbShots.length <= 1;

  // Предзагрузка следующего кадра для мгновенного перелистывания
  if (lbShots.length > 1) {
    const next = lbShots[(lbIndex + 1) % lbShots.length];
    const preload = new Image();
    preload.src = next.originalUrl || next.x332Url;
  }
}

function openLightbox(shots, startIdx = 0) {
  if (!shots?.length) return;
  lbShots = shots;
  $lightbox.hidden = false;
  showLightboxSlide(startIdx);
}

function closeLightbox() {
  $lightbox.hidden = true;
  $lbImg.src = '';
  lbShots = [];
}

$lbPrev.addEventListener('click', () => showLightboxSlide(lbIndex - 1));
$lbNext.addEventListener('click', () => showLightboxSlide(lbIndex + 1));
document.getElementById('lb-close').addEventListener('click', closeLightbox);
$lightbox.addEventListener('click', e => { if (e.target === $lightbox) closeLightbox(); });

// Свайп на телефонах в галерее кадров
let touchStartX = 0;
$lightbox.addEventListener('touchstart', e => {
  touchStartX = e.changedTouches[0]?.clientX || 0;
}, { passive: true });
$lightbox.addEventListener('touchend', e => {
  const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
  if (Math.abs(dx) > 45 && lbShots.length > 1) {
    showLightboxSlide(dx < 0 ? lbIndex + 1 : lbIndex - 1);
  }
}, { passive: true });

$modalBack.addEventListener('click', () => {
  const prev = modalHistory.pop();
  if (prev) openModal(prev.source, prev.id);
});

$modalShare.addEventListener('click', async () => {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Ссылка на аниме скопирована!');
  } catch {
    showToast('Скопируйте ссылку из адресной строки браузера.');
  }
});

$mBody.addEventListener('click', e => {
  const charBtn = e.target.closest('[data-open-char]');
  if (charBtn) {
    const [src, id] = charBtn.dataset.openChar.split(':');
    openCharacterModal(src, id, {
      name: charBtn.dataset.charName,
      role: charBtn.dataset.charRole,
      image: charBtn.dataset.charImg,
    });
    return;
  }
  const relBtn = e.target.closest('[data-open-rel]');
  if (relBtn) {
    const [src, id] = relBtn.dataset.openRel.split(':');
    if (activeDetail) modalHistory.push({ source: activeDetail.source, id: activeDetail.id });
    openModal(src, id);
    return;
  }
  const genreBtn = e.target.closest('[data-pick-genre]');
  if (genreBtn) {
    const src = genreBtn.dataset.pickSource;
    const gId = genreBtn.dataset.pickGenre;
    closeModal(false);
    if (state.source !== src) {
      state.source = src;
      saveSource(src);
      renderSourceUI();
    }
    if (state.view === 'mylist' || state.view === 'schedule') state.view = 'popular';
    state.search = '';
    $q.value = '';
    syncSearchUI();
    customGenre = { source: src, id: gId, ru: genreBtn.textContent.trim() };
    state.genre = gId;
    reloadCatalog();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const shotBtn = e.target.closest('[data-shot-idx]');
  if (shotBtn && activeDetail?.screenshots?.length) {
    openLightbox(activeDetail.screenshots, Number(shotBtn.dataset.shotIdx) || 0);
    return;
  }
  if (e.target.id === 'show-all-chars' && activeDetail) {
    const grid = document.getElementById('chars-grid');
    grid.innerHTML = activeDetail.characters.map(charCardHTML).join('');
    e.target.remove();
  }
});

document.getElementById('close').addEventListener('click', () => closeModal(true));
$modal.addEventListener('click', e => { if (e.target === $modal) closeModal(true); });

document.addEventListener('keydown', e => {
  if (!$lightbox.hidden) {
    if (e.key === 'Escape') return closeLightbox();
    if (e.key === 'ArrowLeft') return showLightboxSlide(lbIndex - 1);
    if (e.key === 'ArrowRight') return showLightboxSlide(lbIndex + 1);
    return;
  }
  if (e.key === 'Escape') {
    if (!$charModal.hidden) return closeCharacterModal();
    if (!$modal.hidden) return closeModal(true);
  }
  if (e.key === '/' && $modal.hidden && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    $q.focus();
  }
});

let scrollTick = false;
window.addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    $toTop.classList.toggle('show', window.scrollY > 500);
    scrollTick = false;
  });
}, { passive: true });
$toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

// --- Старт ---
initStarPicker();
populateSeasons();
applyHashState();
