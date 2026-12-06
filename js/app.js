import {
  GENRES, MANGA_GENRES, VIEWS, getViewsForMedia, MEDIA_SECTIONS, isReadMedia,
  LIST_STATUSES, LIST_STATUS_MAP, getStatusLabel, buildSeasonOptions, PLACEHOLDER_SVG,
} from './constants.js?v=117';
import { canTrackEpisodes, episodeNotificationLabel, esc, formatCountdown, fuzzyTitleScore, isSaekanoPilot, makeManualListCard, parseLibTitleUrl, posterSources, progressLimit, progressLimitLabel, safeImageUrl, tierTextColor } from './utils.js?v=117';
import {
  userList, exportListJSON, importListFile, getListEntry, setListEntry, setListProgress, persistList, resetLocalAccountData,
  getUserNote, setUserNote, getUserDate, setUserDate,
  userProfile, setProfilePatch,
  getCropMeta, saveCropMeta, clearCropMeta,
  getRandomHistory, addRandomHistory, clearRandomHistory,
  getSavedTheme, saveTheme, getSavedSource, saveSource,
  getNotifState, saveNotifState, getUnreadNotifCount, markAllNotifsRead,
  markNotifRead, clearAllNotifs, toggleEntryNotify, disableAllEntryNotifications,
  TIER_IDS, getTierList, saveTierList, setTierPlacement, resetTierList, clearAllTierItems, toggleCharForTier, addCharsBatchForTier,
  addCustomTier, removeCustomTier, moveTierRow, createNewTierList, switchTierList, deleteCustomTierList,
  changeTierTitle, toggleTierListPoolItem, isCharSavedForTier, tierCharacterSection, tierCharacterKey,
  getCustomLists, getCustomListById, getTitleCustomLists, createCustomList, deleteCustomList, toggleTitleInCustomList,
  getWheelItems, saveWheelItems, getWheelHistory, addWheelHistory, removeWheelHistoryItem, clearWheelHistory,
  getEpisodeReviewStats, setEpisodeReview,
} from './storage.js?v=117';
import {
  cardIndex, fetchCatalogPage, fetchSchedule, fetchRandomAnime, fetchAnimeDetail,
  alternativeChapterTotal, fetchCharacterDetail, searchCharactersShiki, hydrateShikiTitlesByIds, fetchShikimoriUserList, fetchHdBannerByMalId,
  prefetchOtherSources, findExactCatalogTitle,
} from './api.js?v=117';
import {
  renderSkeletons, cardHTML, renderScheduleHTML, renderModalSkeleton, renderModalFull, renderEpisodeReviewsHTML,
  charCardHTML, sideCharCardHTML, renderCharacterSkeleton, renderCharacterFull,
  renderAuthModalHTML, renderTransferMenu, renderAvatarInner, readingChapterBadge, animeEpisodeLabel, rememberChapterCount, notificationButton,
} from './ui.js?v=117';
import {
  initAuth, getAuthState, onAuthStatusChange, onCloudListSynced,
  loginWithEmail, registerWithEmail, loginWithGoogle, logoutAccount, forceSyncNow,
  submitFeedbackMessage,
  isAdminUser, fetchAdminFeedback, updateAdminFeedbackStatus, deleteAdminFeedback, fetchAdminUsers,
} from './auth.js?v=117';
import { fetchLibTitleInfo, fetchLibUserLists, fetchLibChapterCount, findLibReadingTitle } from './lib-import.js?v=117';
import { openAccountDeletion } from './account-delete.js?v=117';

// --- Состояние приложения ---
const state = {
  media: 'anime', // 'anime' | 'manga' | 'manhwa'
  source: getSavedSource(),
  view: 'ongoing',
  listTab: 'all',
  page: 1,
  search: '',
  genre: '',
  kind: '',
  season: '',
  status: '',
  rating: '',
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
let bgFrames = [];
let bgIdx = 0;
let bgAutoTimer = null;
let sidePool = [];
let sideNextIdx = 0;
let sideTurn = 0;
let sideTimer = null;
let sideHovered = false;
let authState = { configured: false, user: null, sync: 'local' };
let authResolved = false;
let authTab = 'login';
let editingProfile = false;
let profileFilter = { media: 'all', genre: '', status: '' };

// --- DOM ---
const $mediaSwitcher = document.getElementById('media-switcher');
const $brandSub = document.getElementById('brand-sub');
const $filterFieldKind = document.getElementById('filter-field-kind');
const $filterFieldSeason = document.getElementById('filter-field-season');
const $filterFieldRating = document.getElementById('filter-field-rating');
const $tabs = document.getElementById('tabs');
const $grid = document.getElementById('grid');
const $schedule = document.getElementById('schedule-wrap');
const $head = document.getElementById('head');
const $headSub = document.getElementById('head-sub');
const $viewSwitcher = document.getElementById('view-switcher');
const $sizeSwitcher = document.getElementById('size-switcher');
const $mylistTierlistBtn = document.getElementById('mylist-tierlist-btn');
const $mylistTierlistCnt = document.getElementById('mylist-tierlist-cnt');
const $filtersControls = document.getElementById('filters-controls');
const $filterToggle = document.getElementById('filter-toggle');
const $filterCount = document.getElementById('filter-count');
const $filtersPanel = document.getElementById('filters-panel');
const $mylistBar = document.getElementById('mylist-bar');
const $mylistFilters = document.getElementById('mylist-filters');
const $customListCreator = document.getElementById('custom-list-creator');
const $customListName = document.getElementById('custom-list-name');
const $customListCancel = document.getElementById('custom-list-cancel');
const $customListToolbar = document.getElementById('custom-list-toolbar');
const $mylistSearch = document.getElementById('mylist-search');
const $mylistGenre = document.getElementById('mylist-genre');
const $mylistProgress = document.getElementById('mylist-progress');
const $mylistSort = document.getElementById('mylist-sort');
const $mylistFilterReset = document.getElementById('mylist-filter-reset');
const $listSubtabs = document.getElementById('list-subtabs');
let customListCreatorOpen = false;
let customListPickerOpen = false;
let customListPickerQuery = '';
const $fGenre = document.getElementById('f-genre');
const $fKind = document.getElementById('f-kind');
const $fSeason = document.getElementById('f-season');
const $fStatus = document.getElementById('f-status');
const $fRating = document.getElementById('f-rating');
const $fScoreStars = document.getElementById('f-score-stars');
const $starsRow = document.getElementById('stars-row');
const $starValueLabel = document.getElementById('star-value-label');
const $fSort = document.getElementById('f-sort');
const $fReset = document.getElementById('f-reset');
const $topbar = document.getElementById('topbar');
const $searchWrap = document.getElementById('search-wrap');
const $searchToggle = document.getElementById('search-toggle');
const $searchClose = document.getElementById('search-close');
const $q = document.getElementById('q');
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
const $themeToggle = document.getElementById('theme-toggle');
const $menuToggle = document.getElementById('menu-toggle');
const $sideDrawer = document.getElementById('side-drawer');
const $drawerBackdrop = document.getElementById('drawer-backdrop');
const $drawerClose = document.getElementById('drawer-close');
const $drawerRandomBtn = document.getElementById('drawer-random-btn');
const $drawerHistoryBtn = document.getElementById('drawer-history-btn');
const $drawerThemeBtn = document.getElementById('drawer-theme-btn');
const $drawerThemeLabel = document.getElementById('drawer-theme-label');
const $drawerSourceBadge = document.getElementById('drawer-source-badge');
const $drawerFeedbackBtn = document.getElementById('drawer-feedback-btn');
const $drawerRecsToggle = document.getElementById('drawer-recs-toggle');
const $drawerRecsLabel = document.getElementById('drawer-recs-label');
const $quickStatusPop = document.getElementById('quick-status-pop');
const $footerFeedbackBtn = document.getElementById('footer-feedback-btn');
const $ambientImgA = document.getElementById('ambient-img-a');
const $ambientImgB = document.getElementById('ambient-img-b');
const $shikiModal = document.getElementById('shiki-import-modal');
const $shikiClose = document.getElementById('shiki-imp-close');
const $shikiForm = document.getElementById('shiki-import-form');
const $shikiNickInput = document.getElementById('shiki-nick-input');
const $shikiRunBtn = document.getElementById('shiki-import-run');
const $shikiStatus = document.getElementById('shiki-import-status');
const $shareModal = document.getElementById('share-modal');
const $shareModalClose = document.getElementById('share-modal-close');
const $shareScopeRow = document.getElementById('share-scope-row');
const $shareLinkInput = document.getElementById('share-link-input');
const $shareCopyBtn = document.getElementById('share-copy-btn');
const $fbModal = document.getElementById('feedback-modal');
const $fbClose = document.getElementById('fb-modal-close');
const $fbForm = document.getElementById('feedback-form');
const $fbTopics = document.getElementById('fb-topics');
const $fbContact = document.getElementById('fb-contact');
const $fbText = document.getElementById('fb-text');
const $fbCounter = document.getElementById('fb-counter');
const $fbSubmit = document.getElementById('fb-submit');
const $fbStatus = document.getElementById('fb-status');
const $randomBtn = document.getElementById('random-btn');
const $randomHistoryBtn = document.getElementById('random-history-btn');
const $historyModal = document.getElementById('random-history-modal');
const $historyBody = document.getElementById('history-body');
const $historyClose = document.getElementById('history-close');
const $historyClear = document.getElementById('history-clear');
const $mylistShareBtn = document.getElementById('mylist-share-btn');
const $sharedBanner = document.getElementById('shared-banner');
const $sharedTitle = document.getElementById('shared-title');
const $sharedSub = document.getElementById('shared-sub');
const $sharedExit = document.getElementById('shared-exit');
const $sharedMediaTabs = document.getElementById('shared-media-tabs');
const $sharedStatusTabs = document.getElementById('shared-status-tabs');
const $accountBtn = document.getElementById('account-btn');
const $accAvatar = document.getElementById('acc-avatar');
const $accLabel = document.getElementById('acc-label');
const $authModal = document.getElementById('auth-modal');
const $authBody = document.getElementById('auth-body');
const $modal = document.getElementById('modal');
const $animeBgImg = document.getElementById('anime-bg-img');
const $heroPrev = document.getElementById('hero-prev');
const $heroNext = document.getElementById('hero-next');
const $bgDots = document.getElementById('bg-dots');
const $sideLeft = document.getElementById('side-chars-left');
const $sideRight = document.getElementById('side-chars-right');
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
const $cropModal = document.getElementById('crop-modal');
const $cropTitle = document.getElementById('crop-title');
const $cropSub = document.getElementById('crop-sub');
const $cropStage = document.getElementById('crop-stage');
const $cropImg = document.getElementById('crop-img');
const $cropFrame = document.getElementById('crop-frame');
const $cropZoom = document.getElementById('crop-zoom');
const $cropZoomVal = document.getElementById('crop-zoom-val');
const $cropZoomOut = document.getElementById('crop-zoom-out');
const $cropZoomIn = document.getElementById('crop-zoom-in');
const $cropReset = document.getElementById('crop-reset');
const $cropApply = document.getElementById('crop-apply');
const $cropCancel = document.getElementById('crop-cancel');
const $cropClose = document.getElementById('crop-close');

function showToast(msg) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.hidden = true; }, 2600);
}

// --- Тема и персональный акцентный цвет ---
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $themeToggle.title = theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';
  $themeToggle.setAttribute('aria-label', $themeToggle.title);
  if ($drawerThemeLabel) $drawerThemeLabel.textContent = theme === 'dark' ? 'Тёмная тема' : 'Светлая тема';
  saveTheme(theme);
}
function switchThemeAnimated(originEl = $themeToggle) {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const target = originEl && originEl.getBoundingClientRect().width > 0 ? originEl : $themeToggle;
  const rect = target.getBoundingClientRect();
  const cx = rect.width > 0 ? Math.round(rect.left + rect.width / 2) : Math.round(window.innerWidth - 36);
  const cy = rect.height > 0 ? Math.round(rect.top + rect.height / 2) : 28;
  const maxR = Math.ceil(Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy)
  ));
  document.documentElement.style.setProperty('--theme-x', `${cx}px`);
  document.documentElement.style.setProperty('--theme-y', `${cy}px`);
  document.documentElement.style.setProperty('--theme-r', `${maxR}px`);

  $themeToggle.classList.remove('is-switching');
  void $themeToggle.offsetWidth;
  $themeToggle.classList.add('is-switching');
  setTimeout(() => $themeToggle.classList.remove('is-switching'), 600);

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (typeof document.startViewTransition === 'function' && !reduced) {
    document.documentElement.classList.add('is-theme-ripple');
    const vt = document.startViewTransition(() => {
      applyTheme(next);
    });
    vt.finished.finally(() => document.documentElement.classList.remove('is-theme-ripple'));
  } else {
    document.documentElement.classList.add('theme-fading');
    applyTheme(next);
    setTimeout(() => document.documentElement.classList.remove('theme-fading'), 480);
  }
}
function applyAccent(accent) {
  if (!accent || accent === 'indigo') {
    delete document.documentElement.dataset.accent;
  } else {
    document.documentElement.dataset.accent = accent;
  }
}
function applyDensity(density) {
  const val = density === 'list' ? 'list' : 'normal';
  if (val === 'normal') {
    delete document.documentElement.dataset.density;
  } else {
    document.documentElement.dataset.density = val;
  }
  $viewSwitcher?.querySelectorAll('.view-btn').forEach(btn => {
    const active = btn.dataset.layout === val;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}
function applyCardSize(size) {
  const val = (size === 'sm' || size === 'lg') ? size : 'md';
  if (val === 'md') {
    delete document.documentElement.dataset.cardSize;
  } else {
    document.documentElement.dataset.cardSize = val;
  }
  $sizeSwitcher?.querySelectorAll('.size-btn').forEach(btn => {
    const active = btn.dataset.cardSize === val;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}
applyTheme(getSavedTheme());
applyAccent(userProfile.accent);
applyDensity(userProfile.density);
applyCardSize(userProfile.cardSize);

$viewSwitcher?.addEventListener('click', e => {
  const btn = e.target.closest('[data-layout]');
  if (!btn) return;
  const layout = btn.dataset.layout;
  setProfilePatch({ density: layout });
  applyDensity(layout);
});
$sizeSwitcher?.addEventListener('click', e => {
  const btn = e.target.closest('[data-card-size]');
  if (!btn) return;
  const size = btn.dataset.cardSize;
  setProfilePatch({ cardSize: size });
  applyCardSize(size);
});
$themeToggle.addEventListener('click', () => switchThemeAnimated($themeToggle));

// --- Выдвижная боковая панель (меню, источники и атрибуция) ---
let drawerCloseTimer = null;
function openSideDrawer() {
  if (!$sideDrawer) return;
  clearTimeout(drawerCloseTimer);
  if ($sideDrawer.hidden) pushOverlayHistory('drawer');
  $sideDrawer.hidden = false;
  requestAnimationFrame(() => $sideDrawer.classList.add('is-open'));
  $menuToggle?.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
}
function closeSideDrawer(fromPop = false) {
  if (!$sideDrawer || $sideDrawer.hidden) return;
  $sideDrawer.classList.remove('is-open');
  $menuToggle?.setAttribute('aria-expanded', 'false');
  clearTimeout(drawerCloseTimer);
  drawerCloseTimer = setTimeout(() => {
    $sideDrawer.hidden = true;
    if ($modal.hidden && $authModal.hidden && $historyModal.hidden && $cropModal.hidden && (!$adminModal || $adminModal.hidden)) {
      document.body.style.overflow = '';
    }
  }, 340);
  if (!fromPop) popOverlayHistory();
}

$menuToggle?.addEventListener('click', () => {
  if ($sideDrawer.hidden || !$sideDrawer.classList.contains('is-open')) openSideDrawer();
  else closeSideDrawer();
});
$drawerClose?.addEventListener('click', closeSideDrawer);
$drawerBackdrop?.addEventListener('click', closeSideDrawer);
$drawerRandomBtn?.addEventListener('click', () => {
  closeSideDrawer();
  setTimeout(() => $randomBtn?.click(), 120);
});
$drawerHistoryBtn?.addEventListener('click', () => {
  closeSideDrawer();
  setTimeout(() => openHistoryModal(), 120);
});
document.getElementById('drawer-wheel-btn')?.addEventListener('click', () => {
  closeSideDrawer();
  setTimeout(() => openWheelModal(), 120);
});
$drawerThemeBtn?.addEventListener('click', () => {
  switchThemeAnimated($drawerThemeBtn);
});
$sideDrawer?.addEventListener('click', e => {
  const srcBtn = e.target.closest('[data-set-source]');
  if (!srcBtn) return;
  const nextSrc = srcBtn.dataset.setSource;
  if (nextSrc && nextSrc !== state.source) {
    setSource(nextSrc);
    const label = nextSrc === 'shiki' ? 'Shikimori RU' : nextSrc === 'kitsu' ? 'Kitsu EN' : 'AniList EN';
    showToast(`Источник: ${label}`);
  }
  closeSideDrawer();
});

// --- Анимированный поиск (иконка -> плавное раскрытие) ---
let searchOpen = false;
let searchFocusRaf = null;
function setSearchOpen(open, { focus = true } = {}) {
  searchOpen = Boolean(open);
  cancelAnimationFrame(searchFocusRaf);
  $searchWrap?.classList.toggle('is-open', searchOpen);
  $topbar?.classList.toggle('is-search-open', searchOpen);
  $searchToggle?.setAttribute('aria-expanded', String(searchOpen));
  $q.tabIndex = searchOpen ? 0 : -1;
  $q.disabled = !searchOpen;
  if (searchOpen && focus) {
    searchFocusRaf = requestAnimationFrame(() => $q.focus());
  } else if (!searchOpen) {
    if (document.activeElement === $q) $q.blur();
  }
}
$q.disabled = true;
$searchToggle?.addEventListener('click', () => setSearchOpen(true, { focus: true }));
document.addEventListener('click', e => {
  if (!searchOpen) return;
  if ($q.value.trim().length > 0) return;
  if (e.target.closest('#search-wrap')) return;
  setSearchOpen(false, { focus: false });
});

// --- Звёздный выбор оценки (точный диапазон: 1★ = 1.0–1.9, ..., 9★ = 9.0–10) ---
function initStarPicker() {
  $starsRow.innerHTML = Array.from({ length: 9 }, (_, idx) => {
    const val = idx + 1;
    return `<button type="button" class="star-btn" data-score="${val}" role="radio" aria-checked="false" title="Только ${val}★">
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
    btn.classList.toggle('lit', activeVal > 0 && v === activeVal);
    btn.classList.toggle('exact', selected > 0 && v === selected);
    btn.setAttribute('aria-checked', String(selected === v));
  });
  if (activeVal === 0) {
    $starValueLabel.textContent = 'Любая';
  } else if (activeVal === 9) {
    $starValueLabel.textContent = '9★ (9.0–10)';
  } else {
    $starValueLabel.textContent = `${activeVal}★ (${activeVal}.0–${activeVal}.9)`;
  }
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

function populateKindFilter() {
  const isAnime = state.media === 'anime';
  const hideKind = state.media === 'manhwa' || state.media === 'manhua' || state.media === 'ranobe';
  if ($filterFieldSeason) $filterFieldSeason.hidden = !isAnime;
  if ($filterFieldRating) $filterFieldRating.hidden = !isAnime;
  if ($filterFieldKind) $filterFieldKind.hidden = hideKind;
  if (isAnime) {
    $fKind.innerHTML = `
      <option value="">Любой формат</option>
      <option value="tv">ТВ-сериал</option>
      <option value="movie">Фильм</option>
      <option value="ova">OVA</option>
      <option value="ona">ONA</option>
      <option value="special">Спешл</option>`;
  } else if (state.media === 'manga') {
    $fKind.innerHTML = `
      <option value="">Вся манга</option>
      <option value="manga">Манга</option>
      <option value="one_shot">Ваншот</option>
      <option value="light_novel">Ранобэ</option>`;
  } else {
    $fKind.innerHTML = `<option value="">${state.media === 'ranobe' ? 'Ранобэ и новеллы' : state.media === 'manhua' ? 'Китайская маньхуа' : 'Корейская манхва'}</option>`;
  }
  $fKind.value = state.kind;
}

function renderMediaUI() {
  const sec = MEDIA_SECTIONS[state.media] || MEDIA_SECTIONS.anime;
  $mediaSwitcher?.querySelectorAll('.media-btn').forEach(btn => {
    const active = btn.dataset.media === state.media;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if ($brandSub) $brandSub.textContent = sec.sub;
  $q.placeholder = sec.searchPh;
  $randomBtn.title = sec.randomTitle;
  populateKindFilter();
}

const MEDIA_ORDER = ['anime', 'manga', 'manhwa', 'manhua', 'ranobe'];
let pendingGridMotion = null; // { type: 'flip'|'wave'|'fan'|'scatter'|'vortex', dir: 'next'|'prev' }
let tabSwitchCounter = 0;
let flipCleanupTimer = null;

const ALL_GRID_MOTION_CLASSES = [
  'is-flip-waiting',
  'is-flip-out-next', 'is-flip-out-prev', 'is-flip-in-next', 'is-flip-in-prev',
  'is-tab-wave-out-next', 'is-tab-wave-out-prev', 'is-tab-wave-in-next', 'is-tab-wave-in-prev',
  'is-tab-fan-out', 'is-tab-fan-in',
  'is-tab-scatter-out', 'is-tab-scatter-in',
  'is-tab-vortex-out', 'is-tab-vortex-in',
  'is-tab-tornado-out', 'is-tab-tornado-in',
];

function clearGridFlipClasses() {
  clearTimeout(flipCleanupTimer);
  $grid.classList.remove(...ALL_GRID_MOTION_CLASSES);
  $grid.querySelectorAll('li').forEach(li => {
    if (li.style.length) {
      li.style.removeProperty('--sx');
      li.style.removeProperty('--sy');
      li.style.removeProperty('--sr');
      li.style.removeProperty('--tx');
      li.style.removeProperty('--ty');
      li.style.removeProperty('--mx');
      li.style.removeProperty('--my');
    }
  });
}

function assignOrganicVectors(mode, isOut) {
  const items = $grid.querySelectorAll(':scope > li');
  const maxAnimated = Math.min(items.length, 18);
  let centerX = 0;
  let centerY = 0;
  if (mode === 'tornado' && maxAnimated > 0) {
    const gr = $grid.getBoundingClientRect();
    centerX = gr.left + gr.width / 2;
    centerY = Math.min(gr.top + 260, window.innerHeight * 0.48);
  }
  for (let i = 0; i < maxAnimated; i++) {
    const li = items[i];
    if (mode === 'tornado') {
      const r = li.getBoundingClientRect();
      const cardCx = r.left + r.width / 2;
      const cardCy = r.top + r.height / 2;
      const tx = Math.round(centerX - cardCx);
      const ty = Math.round(centerY - cardCy - 24);
      // Перпендикулярное смещение создаёт настоящую дугу спирали воронки торнадо!
      const mx = Math.round(tx * 0.52 - ty * 0.42);
      const my = Math.round(ty * 0.52 + tx * 0.42);
      li.style.setProperty('--tx', `${tx}px`);
      li.style.setProperty('--ty', `${ty}px`);
      li.style.setProperty('--mx', `${mx}px`);
      li.style.setProperty('--my', `${my}px`);
    } else if (mode === 'scatter') {
      const angle = ((i * 137.508 + (isOut ? 18 : 75)) % 360) * (Math.PI / 180);
      const dist = isOut ? (65 + (i % 4) * 24) : (70 + (i % 5) * 22);
      const sx = Math.round(Math.cos(angle) * dist);
      const sy = Math.round(Math.sin(angle) * dist * 0.72);
      const sr = Math.round(((i % 2 === 0 ? 1 : -1) * (8 + (i % 4) * 4)));
      li.style.setProperty('--sx', `${sx}px`);
      li.style.setProperty('--sy', `${sy}px`);
      li.style.setProperty('--sr', `${sr}deg`);
    } else if (mode === 'vortex') {
      const angle = ((i * 58 + (isOut ? 0 : 120)) % 360) * (Math.PI / 180);
      const dist = isOut ? 42 : 48;
      li.style.setProperty('--sx', `${Math.round(Math.cos(angle) * dist)}px`);
      li.style.setProperty('--sy', `${Math.round(Math.sin(angle) * dist)}px`);
      li.style.setProperty('--sr', `${(i % 2 === 0 ? 1 : -1) * 15}deg`);
    } else if (mode === 'fan') {
      const tilt = ((i % 4) - 1.5) * 2.4;
      li.style.setProperty('--sr', `${tilt.toFixed(1)}deg`);
    }
  }
}

function getMotionClass(motion, phase) {
  const { type, dir } = motion;
  if (type === 'flip') return `is-flip-${phase}-${dir === 'prev' ? 'prev' : 'next'}`;
  if (type === 'wave') return `is-tab-wave-${phase}-${dir === 'prev' ? 'prev' : 'next'}`;
  if (type === 'fan') return `is-tab-fan-${phase}`;
  if (type === 'scatter') return `is-tab-scatter-${phase}`;
  if (type === 'vortex') return `is-tab-vortex-${phase}`;
  if (type === 'tornado') return `is-tab-tornado-${phase}`;
  return `is-tab-wave-${phase}-next`;
}

function triggerGridMotionIn(motion) {
  if (!motion) return;
  clearGridFlipClasses();
  assignOrganicVectors(motion.type, false);
  void $grid.offsetWidth;
  $grid.classList.add(getMotionClass(motion, 'in'));
  const dur = motion.type === 'tornado' ? 1080 : (motion.type === 'scatter' || motion.type === 'vortex' ? 840 : 780);
  flipCleanupTimer = setTimeout(clearGridFlipClasses, dur);
}

async function flipSwapGridHTML(newHtml, motion, signal = null) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const hasExisting = !$grid.hidden && $grid.children.length > 0;
  if (!motion || reduced || !hasExisting) {
    clearGridFlipClasses();
    $grid.innerHTML = newHtml;
    if (motion && !reduced && newHtml) triggerGridMotionIn(motion);
    return;
  }
  clearGridFlipClasses();
  assignOrganicVectors(motion.type, true);
  void $grid.offsetWidth;
  $grid.classList.add(getMotionClass(motion, 'out'));
  if (motion.type === 'tornado') showToast('Очень редкая анимация: Торнадо!');
  const outMs = motion.type === 'tornado' ? 430 : motion.type === 'scatter' ? 250 : motion.type === 'vortex' ? 235 : 205;
  await new Promise(r => setTimeout(r, outMs));
  if (signal?.aborted) return;
  $grid.innerHTML = newHtml;
  triggerGridMotionIn(motion);
}

let sinceLastSpecial = 0;
let sinceLastTornado = 0;
function pickTabMotion(dir) {
  tabSwitchCounter += 1;
  sinceLastSpecial += 1;
  sinceLastTornado += 1;
  // Очень редкая пасхалка (~раз в 18–26 переключений): настоящее спиральное Торнадо!
  if (sinceLastTornado >= 12 && (Math.random() < 0.06 || sinceLastTornado >= 26)) {
    sinceLastTornado = 0;
    sinceLastSpecial = 0;
    return { type: 'tornado', dir };
  }
  // Редкая фишка (примерно раз в 6–9 переключений): разлёт карточек или вихрь
  if (sinceLastSpecial >= 5 && (Math.random() < 0.22 || sinceLastSpecial >= 9)) {
    sinceLastSpecial = 0;
    const special = Math.random() < 0.65 ? 'scatter' : 'vortex';
    return { type: special, dir };
  }
  return { type: tabSwitchCounter % 3 === 0 ? 'fan' : 'wave', dir };
}

function setMediaSection(nextMedia, doReload = true) {
  const valid = MEDIA_SECTIONS[nextMedia] ? nextMedia : 'anime';
  if (state.media === valid && doReload) return;
  const prevIdx = MEDIA_ORDER.indexOf(state.media);
  const nextIdx = MEDIA_ORDER.indexOf(valid);
  const flipDir = nextIdx < prevIdx ? 'prev' : 'next';
  const keepTierList = state.view === 'mylist' && state.listTab === 'tierlist';

  state.media = valid;
  const views = getViewsForMedia(valid);
  if (!views[state.view]) state.view = 'ongoing';
  state.genre = '';
  state.kind = '';
  state.season = '';
  state.status = '';
  state.rating = '';
  state.listTab = keepTierList ? 'tierlist' : 'all';
  customGenre = null;
  $fGenre.value = '';
  $fKind.value = '';
  $fSeason.value = '';
  if ($fStatus) $fStatus.value = '';
  if ($fRating) $fRating.value = '';
  syncSearchUI();
  renderMediaUI();
  populateGenres();
  if (doReload) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    pendingGridMotion = (reduced || keepTierList) ? null : { type: 'flip', dir: flipDir };
    reloadCatalog();
    if (!keepTierList) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

$mediaSwitcher?.addEventListener('click', e => {
  const btn = e.target.closest('[data-media]');
  if (!btn) return;
  setMediaSection(btn.dataset.media, true);
});

function populateGenres() {
  const isRead = isReadMedia(state.media);
  const baseList = isRead ? MANGA_GENRES : GENRES;
  const useNumericId = state.source === 'shiki';
  const list = state.source === 'shiki' ? baseList : baseList.filter(g => !g.shikiOnly);
  const current = state.genre;
  const options = list.map(g =>
    `<option value="${esc(useNumericId ? g.id : g.al)}">${esc(g.ru)}</option>`
  );
  if (customGenre && customGenre.source === state.source && customGenre.media === state.media
      && current === customGenre.id
      && !list.some(g => (useNumericId ? g.id : g.al) === customGenre.id)) {
    options.push(`<option value="${esc(customGenre.id)}">${esc(customGenre.ru)}</option>`);
  }
  $fGenre.innerHTML = '<option value="">Все жанры</option>' + options.join('');
  $fGenre.value = current;
}

const SOURCE_META = {
  shiki:   { badge: 'Shikimori RU', name: 'Shikimori RU' },
  anilist: { badge: 'AniList EN',   name: 'AniList EN' },
  kitsu:   { badge: 'Kitsu EN',     name: 'Kitsu EN' },
};

function renderSourceUI() {
  const isShiki = state.source === 'shiki';
  const meta = SOURCE_META[state.source] || SOURCE_META.shiki;
  if ($drawerSourceBadge) $drawerSourceBadge.textContent = meta.badge;
  $sideDrawer?.querySelectorAll('[data-set-source]').forEach(btn => {
    btn.setAttribute('aria-checked', String(btn.dataset.setSource === state.source));
  });
  if (!isShiki && state.view !== 'mylist') {
    $notice.hidden = false;
    $noticeText.textContent = state.source === 'kitsu'
      ? 'Активен резервный источник Kitsu: интерфейс и жанры на русском, описания тайтлов приходят на английском.'
      : 'Активен резервный источник AniList: интерфейс и жанры на русском, но описания тайтлов приходят на английском.';
    $noticeAction.textContent = 'Вернуть Shikimori RU';
  } else {
    $notice.hidden = true;
  }
  populateGenres();
}

function setSource(src) {
  state.source = SOURCE_META[src] ? src : 'shiki';
  saveSource(state.source);
  state.genre = '';
  $fGenre.value = '';
  renderSourceUI();
  if (state.view === 'mylist' && !state.search) {
    renderMyList();
  } else {
    reloadCatalog();
  }
  // Если сейчас открыта страница тайтла — переключаем и её версию (между Shikimori и AniList)!
  if (!$modal.hidden && activeDetail) {
    const targetId = state.source === 'shiki'
      ? (activeDetail.shikiId || activeDetail.malId)
      : state.source === 'kitsu'
      ? (activeDetail.kitsuId || null)
      : (activeDetail.alId || activeDetail.malId || activeDetail.shikiId);
    const byMalId = Boolean(state.source === 'anilist' && !activeDetail.alId && targetId);
    if (targetId) openModal(state.source, targetId, true, { byMalId, mediaType: activeDetail.mediaType || 'anime' });
  }
}

$noticeAction.addEventListener('click', () => setSource('shiki'));

// --- URL хэш-роутинг (можно делиться ссылками!) ---
function syncHash(itemHash = null) {
  if (suppressHashSync) return;
  const p = new URLSearchParams();
  if (state.media !== 'anime') p.set('media', state.media);
  if (state.view !== 'ongoing') p.set('view', state.view);
  if (state.view === 'mylist' && state.listTab !== 'all') p.set('list', state.listTab);
  if (state.search) p.set('q', state.search);
  if (state.genre) p.set('genre', state.genre);
  if (state.kind) p.set('kind', state.kind);
  if (state.season) p.set('season', state.season);
  if (state.status) p.set('status', state.status);
  if (state.rating) p.set('rating', state.rating);
  if (state.minScore) p.set('score', state.minScore);
  if (state.sort !== 'default') p.set('sort', state.sort);
  if (itemHash) p.set('anime', itemHash);
  const next = p.toString() ? '#' + p.toString() : '';
  if (location.hash !== next) {
    history.replaceState(null, '', next || location.pathname + location.search);
  }
}

function applyHashState() {
  const raw = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(raw);
  const shareParam = p.get('share');
  if (shareParam) {
    openSharedView(shareParam);
    return;
  }
  if (sharedViewState.active) exitSharedView(false);

  const mediaParam = p.get('media');
  state.media = Object.hasOwn(MEDIA_SECTIONS, mediaParam) ? mediaParam : 'anime';
  const views = getViewsForMedia(state.media);
  const view = p.get('view');
  state.view = Object.hasOwn(views, view) ? view : 'ongoing';
  state.listTab = p.get('list') || 'all';
  state.search = (p.get('q') || '').slice(0, 200);
  if (state.view === 'mylist' && state.search) {
    $mylistSearch.value = state.search.slice(0, 120);
    state.search = '';
  }
  state.genre = p.get('genre') || '';
  state.kind = p.get('kind') || '';
  state.season = p.get('season') || '';
  state.status = p.get('status') || '';
  state.rating = p.get('rating') || '';
  state.minScore = p.get('score') || '';
  state.sort = p.get('sort') || 'default';

  renderMediaUI();
  $q.value = state.search;
  syncSearchUI();
  if (state.search) setSearchOpen(true, { focus: false });
  $fKind.value = state.kind;
  $fSeason.value = state.season;
  if ($fStatus) $fStatus.value = state.status;
  if ($fRating) $fRating.value = state.rating;
  renderStarPicker();
  $fSort.value = state.sort;
  renderSourceUI();
  $fGenre.value = state.genre;

  const animeParam = p.get('anime');
  suppressHashSync = true;
  reloadCatalog(false);
  suppressHashSync = false;

  const validSources = ['shiki', 'anilist', 'kitsu'];
  if (animeParam && animeParam.includes(':')) {
    const parts = animeParam.split(':');
    if (parts.length === 3) {
      const [src, mt, id] = parts;
      if (validSources.includes(src) && Object.hasOwn(MEDIA_SECTIONS, mt) && /^\d{1,10}$/.test(id)) {
        openModal(src, id, false, { mediaType: mt });
      }
    } else if (parts.length === 2) {
      const [src, id] = parts;
      if (validSources.includes(src) && /^\d{1,10}$/.test(id)) {
        openModal(src, id, false, { mediaType: 'anime' });
      }
    }
  } else if (!$modal.hidden) {
    closeModal(false);
  }
}

let skipNextHashApply = false;
window.addEventListener('hashchange', () => {
  if (skipNextHashApply) {
    skipNextHashApply = false;
    return;
  }
  applyHashState();
});

function getSectionEntries(media = state.media) {
  return Object.values(userList).filter(e => (e.mediaType || 'anime') === media);
}

// --- Переключатель вкладки персональных рекомендаций «Для вас» ---
const RECS_ENABLED_KEY = 'aninovinki_recs_enabled_v1';
let recsEnabled = (() => {
  try { return localStorage.getItem(RECS_ENABLED_KEY) !== '0'; } catch { return true; }
})();

function renderRecsToggleUI() {
  $drawerRecsToggle?.setAttribute('aria-checked', String(recsEnabled));
  if ($drawerRecsLabel) {
    $drawerRecsLabel.textContent = recsEnabled ? 'Рекомендации включены' : 'Рекомендации скрыты';
  }
}
renderRecsToggleUI();

$drawerRecsToggle?.addEventListener('click', () => {
  recsEnabled = !recsEnabled;
  try { localStorage.setItem(RECS_ENABLED_KEY, recsEnabled ? '1' : '0'); } catch {}
  renderRecsToggleUI();
  if (!recsEnabled && state.view === 'foryou') {
    state.view = 'ongoing';
    reloadCatalog();
  } else {
    renderTabs();
  }
  showToast(recsEnabled ? 'Вкладка «Для вас» включена' : 'Вкладка «Для вас» скрыта');
});

// --- Вкладки и подвкладки ---
const MOBILE_PRIMARY_VIEWS = new Set(['ongoing', 'mylist']);

function renderTabs() {
  const views = getViewsForMedia(state.media);
  const totalSaved = getSectionEntries(state.media).length;
  const entries = Object.entries(views).filter(([key]) => key !== 'foryou' || recsEnabled);
  const secondary = entries.filter(([key]) => !MOBILE_PRIMARY_VIEWS.has(key));
  const activeSecondary = !state.search ? secondary.find(([key]) => state.view === key) : null;
  const moreLabel = activeSecondary ? activeSecondary[1].label : 'Разделы';

  const tabsHtml = entries.map(([key, v]) => {
    const selected = !state.search && state.view === key;
    const badge = key === 'mylist' && totalSaved > 0 ? `<span class="tab-badge">${totalSaved}</span>` : '';
    const secCls = MOBILE_PRIMARY_VIEWS.has(key) ? '' : ' tab-secondary-mobile';
    return `<button class="tab${secCls}" role="tab" type="button" data-view="${key}" aria-selected="${selected}">${esc(v.label)}${badge}</button>`;
  }).join('');

  const moreHtml = secondary.length ? `
    <div class="tab-more-wrap">
      <button class="tab-more-btn${activeSecondary ? ' is-active' : ''}" id="tab-more-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="tab-more-menu">
        <span>${esc(moreLabel)}</span>
        <span class="tab-more-chev" aria-hidden="true">▾</span>
      </button>
    </div>` : '';

  $tabs.innerHTML = tabsHtml + moreHtml;

  // Выпадающее меню держим прямо в body (position: fixed), чтобы overflow родителя его не обрезал
  let $moreMenu = document.getElementById('tab-more-menu');
  if (!$moreMenu) {
    $moreMenu = document.createElement('div');
    $moreMenu.id = 'tab-more-menu';
    $moreMenu.className = 'tab-more-menu';
    $moreMenu.setAttribute('role', 'menu');
    $moreMenu.hidden = true;
    document.body.appendChild($moreMenu);
  }
  $moreMenu.hidden = true;
  $moreMenu.innerHTML = secondary.map(([key, v]) => {
    const selected = !state.search && state.view === key;
    return `<button class="tab-more-opt" role="menuitemradio" type="button" data-more-view="${key}" aria-checked="${selected}" tabindex="-1">${esc(v.label)}</button>`;
  }).join('');

  const activeTab = $tabs.querySelector('.tab:not(.tab-secondary-mobile)[aria-selected="true"]') || $tabs.querySelector('.tab[aria-selected="true"]');
  if (activeTab && typeof activeTab.scrollIntoView === 'function') {
    activeTab.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
  }
}

document.addEventListener('click', e => {
  const moreBtn = e.target.closest('#tab-more-btn');
  const menu = document.getElementById('tab-more-menu');
  if (moreBtn && menu) {
    e.stopPropagation();
    const open = menu.hidden;
    if (open) {
      const rect = moreBtn.getBoundingClientRect();
      const above = Math.max(0, rect.top - 20);
      const below = Math.max(0, window.innerHeight - rect.bottom - 20);
      menu.style.maxHeight = `${Math.max(above, below)}px`;
      menu.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
      menu.hidden = false;
      const opensUp = menu.offsetHeight > below && above > below;
      menu.style.top = opensUp ? 'auto' : `${Math.round(rect.bottom + 8)}px`;
      menu.style.bottom = opensUp ? `${Math.round(window.innerHeight - rect.top + 8)}px` : 'auto';
      moreBtn.setAttribute('aria-expanded', 'true');
      (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild)?.focus({ preventScroll: true });
    } else {
      closeMoreMenu(menu, true);
    }
    return;
  }
  const opt = e.target.closest('[data-more-view]');
  if (opt && menu) {
    const nextView = opt.dataset.moreView;
    closeMoreMenu(menu);
    if (nextView) {
      state.search = '';
      if ($q) $q.value = '';
      syncSearchUI();
      state.view = nextView;
      reloadCatalog();
      document.getElementById('tab-more-btn')?.focus({ preventScroll: true });
    }
    return;
  }
  if (menu && !menu.hidden && !e.target.closest('#tab-more-menu')) {
    closeMoreMenu(menu);
  }
});

function closeMoreMenu(menu, returnFocus = false) {
  menu.hidden = true;
  const button = document.getElementById('tab-more-btn');
  button?.setAttribute('aria-expanded', 'false');
  if (returnFocus) button?.focus({ preventScroll: true });
}

window.addEventListener('resize', () => {
  const menu = document.getElementById('tab-more-menu');
  if (menu && !menu.hidden) closeMoreMenu(menu);
});

document.addEventListener('keydown', event => {
  const menu = document.getElementById('tab-more-menu');
  if (!menu || menu.hidden) return;
  if (event.key === 'Escape' || event.key === 'Tab') {
    closeMoreMenu(menu, event.key === 'Escape');
    if (event.key === 'Escape') event.preventDefault();
    return;
  }
  if (!menu.contains(event.target) || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const options = Array.from(menu.querySelectorAll('[data-more-view]'));
  if (!options.length) return;
  event.preventDefault();
  const index = options.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
    : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
  options[next].focus();
});

function renderListSubtabs() {
  const isRead = isReadMedia(state.media);
  const entries = getSectionEntries(state.media);
  const entryKeys = new Set(entries.map(e => e.key));
  const counts = { all: entries.length, favorite: 0 };
  for (const s of LIST_STATUSES) counts[s.id] = 0;
  for (const e of entries) {
    if (e.listStatus) counts[e.listStatus] = (counts[e.listStatus] || 0) + 1;
    if (e.favorite) counts.favorite += 1;
  }

  const tl = getTierList();
  const sectionKeys = new Set(Object.values(userList).filter(it => (it.mediaType || 'anime') === state.media).map(it => it.key));
  for (const it of (tl.extraTitles || [])) {
    if ((it?.mediaType || 'anime') === state.media) sectionKeys.add(it.key);
  }
  const placedTotal = tl.tierDefs.titles.reduce((acc, t) => acc + (tl.titles[t.id] || []).filter(key => sectionKeys.has(key)).length, 0)
    + tl.tierDefs.characters.reduce((acc, t) => acc + (tl.characters[t.id] || []).filter(key =>
      tl.savedChars[key] && tierCharacterSection(tl.savedChars[key]) === state.media).length, 0);
  counts.tierlist = placedTotal;

  const customLists = getCustomLists();
  const baseTabs = [
    { id: 'all', label: 'Все' },
    { id: 'favorite', label: 'Любимое' },
    ...LIST_STATUSES.map(s => ({ id: s.id, label: isRead ? s.readLabel : s.label })),
  ];
  const baseHtml = baseTabs.map(t => `
    <button class="subtab" role="tab" type="button" data-subtab="${t.id}" aria-selected="${state.listTab === t.id}">
      ${esc(t.label)} <span class="cnt">${counts[t.id] || 0}</span>
    </button>`).join('');
  const customHtml = customLists.map(cl => {
    const cnt = cl.items.filter(k => entryKeys.has(k)).length;
    const tabId = `custom:${cl.id}`;
    return `
      <div class="subtab-custom-wrap">
        <button class="subtab" role="tab" type="button" data-subtab="${esc(tabId)}" aria-selected="${state.listTab === tabId}">
          ${esc(cl.name)} <span class="cnt">${cnt}</span>
        </button>
        <button type="button" class="subtab-custom-del" data-del-custom-list="${esc(cl.id)}" title="Удалить список «${esc(cl.name)}»" aria-label="Удалить список «${esc(cl.name)}»">×</button>
      </div>`;
  }).join('');
  const addCustomBtn = `<button class="subtab subtab-add-custom ${customListCreatorOpen ? 'is-open' : ''}" type="button" id="add-custom-list-btn" aria-expanded="${customListCreatorOpen}">+ Свой список</button>`;
  $listSubtabs.innerHTML = baseHtml + customHtml + addCustomBtn;
  if ($mylistTierlistBtn) {
    const isTl = state.listTab === 'tierlist';
    $mylistTierlistBtn.classList.toggle('is-active', isTl);
    $mylistTierlistBtn.setAttribute('aria-pressed', String(isTl));
  }
  if ($mylistTierlistCnt) $mylistTierlistCnt.textContent = String(counts.tierlist || 0);
}

function updateHeading() {
  const views = getViewsForMedia(state.media);
  if (!views[state.view] || (state.view === 'foryou' && !recsEnabled)) state.view = 'ongoing';
  const isMyList = state.view === 'mylist' && !state.search;
  const isTierList = isMyList && state.listTab === 'tierlist';
  const isSchedule = state.media === 'anime' && state.view === 'schedule' && !state.search;
  const isForYou = state.view === 'foryou' && !state.search;
  const hideFilters = isMyList || isSchedule || isForYou;

  $filtersControls.style.display = hideFilters ? 'none' : '';
  if ($viewSwitcher) $viewSwitcher.hidden = isSchedule || isTierList;
  if ($sizeSwitcher) $sizeSwitcher.hidden = isSchedule || isTierList;
  if (hideFilters) setFiltersOpen(false);
  $mylistBar.hidden = !isMyList;
  if ($customListCreator && !isMyList) {
    customListCreatorOpen = false;
    $customListCreator.hidden = true;
  }
  if ($customListToolbar && (!isMyList || isTierList || !state.listTab.startsWith('custom:'))) {
    $customListToolbar.hidden = true;
  }
  $mylistFilters.hidden = !isMyList || isTierList;
  $grid.hidden = isSchedule || isTierList;
  $schedule.hidden = !isSchedule;
  if ($tierlistWrap) $tierlistWrap.hidden = !isTierList;

  const activeCount = [
    state.genre,
    state.kind,
    state.media === 'anime' ? state.season : '',
    state.status,
    state.media === 'anime' ? state.rating : '',
    state.minScore,
    state.sort !== 'default' ? state.sort : '',
  ].filter(Boolean).length;

  $filterCount.textContent = String(activeCount);
  $filterCount.hidden = activeCount === 0;
  $fReset.hidden = activeCount === 0;

  if (state.search) {
    const secName = state.media === 'ranobe' ? 'ранобэ' : state.media === 'manhwa' ? 'манхвы' : state.media === 'manhua' ? 'маньхуа' : state.media === 'manga' ? 'манги' : 'каталогу';
    $head.textContent = `Поиск: «${state.search}»`;
    $headSub.textContent = `Результаты поиска по ${secName}`;
  } else {
    $head.textContent = views[state.view].label;
    $headSub.textContent = views[state.view].sub;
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

// --- Рендер «Моих списков» (раздельно для Аниме / Манги / Манхвы) ---
let myListRenderRevision = 0;
const libCoverRequests = new Map();
const libCatalogMatches = new Map();
const progressLookups = new Map();

function readLibTitleInfo(url) {
  if (!libCoverRequests.has(url)) {
    if (libCoverRequests.size >= 120) libCoverRequests.delete(libCoverRequests.keys().next().value);
    libCoverRequests.set(url, fetchLibTitleInfo(url).catch(() => {
      libCoverRequests.delete(url);
      return null;
    }));
  }
  return libCoverRequests.get(url);
}

async function resolveLibCatalogDetail(item, signal) {
  if (!parseLibTitleUrl(item?.externalUrl)) return null;
  const ids = isSaekanoPilot(item) ? [{ source: 'shiki', id: '29317' }] : [];
  if (item.shikiId || item.malId) ids.push({ source: 'shiki', id: item.shikiId || item.malId });
  if (item.alId) ids.push({ source: 'anilist', id: item.alId });
  const previous = libCatalogMatches.get(item.externalUrl);
  if (previous) ids.unshift(previous);
  for (const candidate of ids) {
    try { return await fetchAnimeDetail(candidate.source, candidate.id, signal, { mediaType: item.mediaType }); }
    catch (error) { if (signal?.aborted || error?.name === 'AbortError') throw error; }
  }
  const info = await readLibTitleInfo(item.externalUrl);
  signal?.throwIfAborted();
  for (const [source, id] of [['shiki', info?.shikiId], ['anilist', info?.alId]]) {
    if (!id || ids.some(candidate => candidate.source === source && String(candidate.id) === String(id))) continue;
    try { return await fetchAnimeDetail(source, id, signal, { mediaType: item.mediaType }); }
    catch (error) { if (signal?.aborted || error?.name === 'AbortError') throw error; }
  }
  const names = [...(info?.names || []), item.titleRu, item.titleEn, item.title];
  const match = await findExactCatalogTitle(names, info?.year, item.mediaType, signal);
  if (!match) return null;
  const detail = await fetchAnimeDetail(match.source, match.id, signal, { mediaType: item.mediaType });
  libCatalogMatches.set(item.externalUrl, match);
  return detail;
}

function readTitleProgress(item) {
  const time = Date.now();
  const cached = progressLookups.get(item.key);
  if (cached && time - cached.time < 15 * 60_000) return cached.request;
  if (progressLookups.size >= 250) progressLookups.delete(progressLookups.keys().next().value);
  const request = loadTitleProgress(item).catch(() => null);
  progressLookups.set(item.key, { request, time });
  return request;
}

const LIB_GENERIC_FORMATS = new Set(['AnimeLib', 'MangaLib', 'RanobeLib', '']);

function needsLibMetadata(entry) {
  if (!entry || entry.source !== 'lib') return false;
  return LIB_GENERIC_FORMATS.has(entry.format || '') || !Array.isArray(entry.genres) || !entry.genres.length;
}

function extractMetaFields(detail, item) {
  if (!detail) return null;
  const out = {};
  if (detail.episodes) out.episodes = detail.episodes;
  if (detail.episodesAired) out.episodesAired = detail.episodesAired;
  if (detail.status) out.status = detail.status;
  if (detail.statusRu) out.statusRu = detail.statusRu;
  if (detail.score) out.score = detail.score;
  if (detail.format && !LIB_GENERIC_FORMATS.has(detail.format)) out.format = detail.format;
  const season = detail.seasonRu || (detail.airedRu ? String(detail.airedRu).match(/\b(19|20)\d{2}\b/)?.[0] : '') || '';
  if (season) out.seasonRu = season;
  if (Array.isArray(detail.genres) && detail.genres.length) {
    out.genres = detail.genres.slice(0, 4).map(g => ({ id: String(g.id || ''), ru: g.ru }));
  }
  if (detail.nextEpisodeAt) out.nextEpisodeAt = detail.nextEpisodeAt;
  if (detail.shikiId) out.shikiId = String(detail.shikiId);
  if (detail.malId) out.malId = String(detail.malId);
  if (detail.alId) out.alId = String(detail.alId);
  if (detail.titleRu && !item?.titleRu) out.titleRu = detail.titleRu;
  if (detail.titleEn && !item?.titleEn) out.titleEn = detail.titleEn;
  if (detail.origTitle && !item?.origTitle) out.origTitle = detail.origTitle;
  if ((!item?.poster || item.poster === PLACEHOLDER_SVG) && safeImageUrl(detail.poster)) {
    out.poster = detail.poster;
    if (safeImageUrl(detail.posterLarge)) out.posterLarge = detail.posterLarge;
  }
  return Object.keys(out).length ? out : null;
}

async function loadTitleProgress(item) {
  if (isSaekanoPilot(item)) return { episodes: 1, episodesAired: 1, status: 'released' };
  const signal = AbortSignal.timeout(12_000);
  if (isReadMedia(item.mediaType)) {
    const out = {};
    try {
      const url = parseLibTitleUrl(item.externalUrl)?.externalUrl || await findLibReadingTitle(item, signal);
      const count = url && await fetchLibChapterCount(url, signal);
      if (count > 0) {
        rememberChapterCount(item.key, count);
        out.episodesAired = count;
      }
    } catch { /* An unavailable Lib catalog can still have a matching AniList or Kitsu record. */ }
    if (!out.episodesAired) {
      const episodes = await alternativeChapterTotal(item, AbortSignal.timeout(12_000)).catch(() => 0);
      if (episodes > 0) {
        rememberChapterCount(item.key, episodes, true);
        out.episodes = episodes;
      }
    }
    if (needsLibMetadata(item)) {
      const detail = await resolveLibCatalogDetail(item, AbortSignal.timeout(12_000)).catch(() => null);
      const meta = extractMetaFields(detail, item);
      if (meta) Object.assign(meta, out), Object.assign(out, meta);
    }
    return Object.keys(out).length ? out : null;
  }
  const detail = item.source === 'lib' ? await resolveLibCatalogDetail(item, signal)
    : item.source === 'manual' ? null
    : await fetchAnimeDetail(item.source, item.id, signal, { mediaType: item.mediaType });
  return extractMetaFields(detail, item);
}

function saveTitleProgress(entry, fields) {
  if (!fields || !entry) return entry;
  const changed = Object.entries(fields).some(([key, value]) => {
    if (value == null || value === '') return false;
    if (key === 'genres') return Array.isArray(value) && value.length > 0 && (!Array.isArray(entry.genres) || !entry.genres.length);
    return entry[key] !== value;
  });
  if (!changed) return entry;
  return setListEntry({ ...entry, ...fields }, {});
}

function applyLibCover(item, image, fields) {
  if (!fields?.poster) return;
  const saved = getListEntry(item.key);
  if (saved?.externalUrl === item.externalUrl && saved.poster !== fields.poster) {
    Object.assign(saved, fields);
    persistList(false);
  }
  Object.assign(item, fields);
  if (!image.isConnected) return;
  const cover = posterSources(item, true);
  if (cover.fallback) image.dataset.posterFallback = cover.fallback;
  image.dataset.imageFallback = 'poster';
  if (image.src !== cover.src) image.src = cover.src;
  const zoom = image.closest('[data-open-poster]');
  if (zoom) zoom.dataset.openPoster = cover.src;
}

function loadMissingLibCover(item, image) {
  if (!item?.externalUrl || !image || !image.isConnected) return;
  readLibTitleInfo(item.externalUrl).then(info => {
    if (info?.poster) {
      applyLibCover(item, image, { poster: info.poster, ...(info.posterLarge ? { posterLarge: info.posterLarge } : {}) });
    } else {
      loadCatalogCoverForLib(item, image);
    }
  });
}

function loadCatalogCoverForLib(item, image) {
  if (!item || !image.isConnected || image.dataset.catalogCoverTried) return;
  image.dataset.catalogCoverTried = '1';
  resolveLibCatalogDetail(item).then(detail => {
    if (safeImageUrl(detail?.poster)) applyLibCover(item, image, { poster: detail.poster, posterLarge: detail.posterLarge || detail.poster });
  }).catch(() => {});
}

const libCoverObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    libCoverObserver.unobserve(target);
    const key = target.closest('[data-card-key]')?.dataset.cardKey;
    loadMissingLibCover(cardIndex.get(key), target);
  }
}, { rootMargin: '100px' }) : null;

function observeMissingLibCovers() {
  libCoverObserver?.disconnect();
  $grid.querySelectorAll('[data-lib-cover]').forEach(image => libCoverObserver?.observe(image));
  progressObserver?.disconnect();
  $grid.querySelectorAll('[data-card-key]').forEach(card => {
    const entry = getListEntry(card.dataset.cardKey);
    if (entry && (isSaekanoPilot(entry) && !entry.episodes || !entry.episodes && entry.source !== 'manual'
      || needsLibMetadata(entry)
      || ['ongoing', 'releasing', 'hiatus'].includes(String(entry.status).toLowerCase()))) progressObserver?.observe(card);
  });
}

function observeCatalogChapters() {
  $grid.querySelectorAll('[data-card-key]').forEach(card => {
    const item = cardIndex.get(card.dataset.cardKey);
    if (!isReadMedia(item?.mediaType) || item.episodes || progressLimit(item) || card.dataset.catalogChapters) return;
    card.dataset.catalogChapters = '1';
    progressObserver?.observe(card);
  });
}

function updateChapterBadges(card, item) {
  card.querySelectorAll('.card-chapters, .badge-ep, .list-ep-sep').forEach(badge => {
    badge.textContent = `${badge.matches('.list-ep-sep') ? ' · ' : ''}${readingChapterBadge(item)}`;
  });
}

const tierProgressItems = new WeakMap();
function observeTierProgress(label, item) {
  if (!label || !item || item.episodes || progressLimit(item)) return;
  tierProgressItems.set(label, item);
  progressObserver?.observe(label);
}

const progressObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    progressObserver.unobserve(target);
    visibleProgressQueue.add(target);
  }
  void loadVisibleProgress();
}) : null;
const visibleProgressQueue = new Set();
let loadingVisibleProgress = false;

async function loadVisibleProgress() {
  if (loadingVisibleProgress) return;
  loadingVisibleProgress = true;
  try {
    while (visibleProgressQueue.size) {
      const batch = [...visibleProgressQueue].slice(0, 3);
      batch.forEach(card => visibleProgressQueue.delete(card));
      await Promise.allSettled(batch.map(async card => {
        if (!card.isConnected) return;
        const tierItem = tierProgressItems.get(card);
        if (tierItem) {
          const fields = await readTitleProgress(tierItem);
          if (fields && card.isConnected) {
            const updated = { ...tierItem, ...fields };
            card.textContent = isReadMedia(tierItem.mediaType) ? readingChapterBadge(updated) : animeEpisodeLabel(updated);
            const saved = getListEntry(tierItem.key);
            if (saved === tierItem) saveTitleProgress(saved, fields);
          }
          return;
        }
        const key = card.dataset.cardKey;
        if (card.dataset.catalogChapters) {
          const item = cardIndex.get(key);
          if (!item) return;
          const fields = await readTitleProgress(item);
          if (fields && card.isConnected) {
            updateChapterBadges(card, { ...item, ...fields });
            if (hpActiveCard === card) {
              const label = $hoverPreview.querySelector('[data-hover-chapters]');
              if (label) label.textContent = readingChapterBadge({ ...item, ...fields });
            }
          }
          return;
        }
        if (state.view !== 'mylist' || sharedViewState.active) return;
        const entry = getListEntry(key);
        if (!entry) return;
        const uid = getAuthState().user?.uid;
        const fields = await readTitleProgress(entry);
        if (getListEntry(key) && uid === getAuthState().user?.uid) {
          saveTitleProgress(getListEntry(key), fields);
          updateCardProgressInPlace(key);
        }
      }));
    }
  } finally {
    loadingVisibleProgress = false;
  }
}

function renderCustomListToolbar(activeList, sectionEntries) {
  if (!$customListToolbar) return;
  if (!activeList) {
    $customListToolbar.hidden = true;
    $customListToolbar.innerHTML = '';
    return;
  }
  const inListSet = new Set(activeList.items);
  const sectionCount = sectionEntries.filter(it => inListSet.has(it.key)).length;
  const q = customListPickerQuery.trim();
  const pickerEntries = customListPickerOpen
    ? (q ? sectionEntries.filter(it => fuzzyTitleScore(it, q) >= 120) : sectionEntries)
    : [];
  $customListToolbar.hidden = false;
  $customListToolbar.innerHTML = `
    <div class="custom-list-toolbar-head">
      <div class="custom-list-toolbar-info">
        <strong>${esc(activeList.name)}</strong>
        <span>В этом разделе: ${sectionCount}</span>
      </div>
      <div class="custom-list-toolbar-actions">
        <button type="button" class="mini-pill-btn ${customListPickerOpen ? 'is-active' : ''}" id="custom-list-add-btn">
          ${customListPickerOpen ? 'Готово' : '+ Добавить тайтлы'}
        </button>
      </div>
    </div>
    ${customListPickerOpen ? `
      <div class="tl-picker-panel custom-list-picker">
        <div class="tl-picker-panel-head">
          <span>Отметьте тайтлы, которые должны входить в «${esc(activeList.name)}»</span>
          <input type="search" class="tl-char-input custom-list-picker-search" id="custom-list-picker-search" placeholder="Найти в моём списке…" value="${esc(customListPickerQuery)}" autocomplete="off">
        </div>
        ${pickerEntries.length ? `
          <div class="tl-char-results">
            ${pickerEntries.map(it => {
              const name = it.titleRu || it.title;
              const picked = inListSet.has(it.key);
              const cover = posterSources(it, it.source === 'lib');
              return `
                <button type="button" class="tl-char-pick ${picked ? 'is-added' : ''}" data-cl-pick="${esc(it.key)}">
                  <img src="${esc(cover.src)}" alt="${esc(name)}" loading="lazy" data-image-fallback="poster">
                  <span>${esc(name)}</span>
                  <span class="tl-char-badge">${picked ? '✓' : '+'}</span>
                </button>`;
            }).join('')}
          </div>` : `<div class="tl-char-hint">${sectionEntries.length ? 'Ничего не найдено по запросу.' : 'Сначала добавьте тайтлы в «Мои списки» кнопкой «+ В список».'}</div>`}
      </div>` : ''}`;
}

function renderMyList() {
  const revision = ++myListRenderRevision;
  if (listController) listController.abort();
  $moreWrap.hidden = true;
  if (state.listTab.startsWith('custom:') && !getCustomListById(state.listTab.slice(7))) {
    state.listTab = 'all';
    syncHash();
  }
  renderListSubtabs();
  if (state.listTab === 'tierlist') {
    if ($viewSwitcher) $viewSwitcher.hidden = true;
    if ($sizeSwitcher) $sizeSwitcher.hidden = true;
    if ($customListCreator) $customListCreator.hidden = true;
    if ($customListToolbar) $customListToolbar.hidden = true;
    $mylistFilters.hidden = true;
    if ($grid) $grid.hidden = true;
    if ($tierlistWrap) $tierlistWrap.hidden = false;
    renderTierListView();
    return;
  }
  if ($viewSwitcher) $viewSwitcher.hidden = false;
  if ($sizeSwitcher) $sizeSwitcher.hidden = false;
  if ($grid) $grid.hidden = false;
  if ($tierlistWrap) $tierlistWrap.hidden = true;
  if ($customListCreator) $customListCreator.hidden = !customListCreatorOpen;
  $mylistFilters.hidden = false;

  // Стабильная сортировка по времени добавления — карточки не прыгают при +/-!
  const all = getSectionEntries(state.media).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const customListId = state.listTab.startsWith('custom:') ? state.listTab.slice(7) : null;
  const activeCustomList = customListId ? getCustomListById(customListId) : null;
  renderCustomListToolbar(activeCustomList, all);

  const customSet = activeCustomList ? new Set(activeCustomList.items) : null;
  const scoped = activeCustomList
    ? all.filter(it => customSet.has(it.key))
    : state.listTab === 'all'
    ? all
    : state.listTab === 'favorite'
    ? all.filter(it => Boolean(it.favorite))
    : all.filter(it => it.listStatus === state.listTab);
  const selectedGenre = $mylistGenre.value;
  const names = [...new Set(all.flatMap(listGenres))].sort((a, b) => a.localeCompare(b, 'ru'));
  $mylistGenre.replaceChildren(new Option('Все жанры', ''), ...names.map(name => new Option(name, name)));
  $mylistGenre.value = names.includes(selectedGenre) ? selectedGenre : '';
  const query = $mylistSearch.value.trim();
  const genre = $mylistGenre.value;
  const progress = $mylistProgress.value;
  const sorting = $mylistSort.value;
  const hasFilters = Boolean(query || genre || progress);
  $mylistFilterReset.hidden = !hasFilters && sorting === 'recent';
  const filtered = scoped.filter(item => {
    if (query && fuzzyTitleScore(item, query) < 120) return false;
    if (genre && !listGenres(item).includes(genre)) return false;
    return matchesListProgress(item, progress);
  });
  if (sorting === 'title') filtered.sort((a, b) => (a.titleRu || a.title).localeCompare(b.titleRu || b.title, 'ru'));
  if (sorting === 'score') filtered.sort((a, b) => (Number(b.userScore) || 0) - (Number(a.userScore) || 0));
  filtered.forEach(it => cardIndex.set(it.key, it));

  const isRead = isReadMedia(state.media);
  const itemWord = state.media === 'ranobe' ? 'ранобэ' : state.media === 'manhwa' ? 'манхву' : state.media === 'manhua' ? 'маньхуа' : state.media === 'manga' ? 'мангу' : 'аниме';
  if (!filtered.length) {
    $grid.innerHTML = '';
    const emptyTitle = activeCustomList && !hasFilters
      ? `Список «${activeCustomList.name}» пока пуст`
      : hasFilters && all.length ? 'Ничего не найдено' : all.length === 0 ? 'Ваш список пока пуст' : 'Здесь пока пусто';
    const emptyMsg = activeCustomList && !hasFilters
      ? (all.length
        ? 'Нажмите «+ Добавить тайтлы» выше или отметьте этот список через «+ В список» на карточке.'
        : `Сначала добавляйте ${itemWord} в общий список, а затем включайте их в свои подборки.`)
      : hasFilters && all.length
      ? 'Измените запрос или сбросьте фильтры списка.'
      : all.length === 0
      ? `Добавляйте ${itemWord} кнопкой «+ В список» на карточке или внутри окна тайтла. Войдите в аккаунт для синхронизации между устройствами.`
      : 'В этой категории пока нет тайтлов.';
    const emptyActions = activeCustomList && !hasFilters && all.length
      ? '<button class="btn-primary" type="button" data-action="open-custom-picker">+ Добавить тайтлы</button>'
      : hasFilters && all.length
      ? ''
      : '<button class="btn-primary" type="button" data-action="go-ongoing">Перейти к новинкам</button>';
    showState(emptyTitle, emptyMsg, emptyActions);
    return;
  }
  hideState();
  const listHtml = filtered.map((it, i) => cardHTML(it, true, state.source, null, i < 8, customListId)).join('');
  if (pendingGridMotion) {
    const motion = pendingGridMotion;
    pendingGridMotion = null;
    filtered.slice(0, 8).forEach(it => { if (it.poster) { const p = new Image(); p.src = posterSources(it, it.source === 'lib').src; } });
    flipSwapGridHTML(listHtml, motion).then(() => { if (revision === myListRenderRevision) observeMissingLibCovers(); });
  } else {
    $grid.innerHTML = listHtml;
    observeMissingLibCovers();
  }

  // Пакетно дотягиваем русские названия и метаданные (формат/сезон/жанры/оценку) для записей с Shikimori ID
  if (state.source === 'shiki') {
    const needHydrate = filtered.filter(it => (it.shikiId || it.malId) && (!it.titleRu || needsLibMetadata(it)));
    if (needHydrate.length) {
      const ids = needHydrate.map(it => it.shikiId || it.malId);
      hydrateShikiTitlesByIds(ids, undefined, isRead).then(hydrated => {
        if (!hydrated.length) return;
        const bySid = new Map(hydrated.map(h => [String(h.shikiId || h.id), h]));
        let updated = false;
        for (const it of needHydrate) {
          const entry = userList[it.key];
          const h = entry && bySid.get(String(entry.shikiId || entry.malId));
          if (!h) continue;
          const fields = extractMetaFields(h, entry);
          if (fields) {
            saveTitleProgress(entry, fields);
            updateCardProgressInPlace(entry.key);
            updated = true;
          }
        }
        if (updated) persistList(false);
      }).catch(() => {});
    }
  }
}

function listGenres(item) {
  return (Array.isArray(item.genres) ? item.genres : []).map(genre => typeof genre === 'string' ? genre : genre?.ru)
    .filter(name => typeof name === 'string' && name.trim());
}

function matchesListProgress(item, progress) {
  const watched = Number(item.watchedEp) || 0;
  const finished = item.listStatus === 'completed' || (item.episodes > 0 && watched >= item.episodes);
  if (progress === 'new') return !watched && !finished;
  if (progress === 'started') return watched > 0 && !finished;
  if (progress === 'finished') return finished;
  return true;
}

$mylistFilters.addEventListener('submit', event => event.preventDefault());
$mylistFilters.addEventListener('input', () => renderMyList());
$mylistFilters.addEventListener('reset', () => queueMicrotask(renderMyList));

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

// --- Загрузка каталога и автоматическая догрузка при прокрутке ---
let isLoadingPage = false;

function isAnyModalOpen() {
  if (document.querySelector('dialog[open]')) return true;
  return Boolean(
    !$modal.hidden || !$authModal.hidden || !$cropModal.hidden || !$historyModal.hidden
    || ($notifModal && !$notifModal.hidden)
    || ($wheelModal && !$wheelModal.hidden)
    || ($epRevModal && !$epRevModal.hidden)
    || ($sideDrawer && !$sideDrawer.hidden)
    || ($shikiModal && !$shikiModal.hidden)
    || ($shareModal && !$shareModal.hidden)
    || ($fbModal && !$fbModal.hidden)
  );
}

// --- Живой атмосферный фон каталога (плавная смена артов аниме/манги) ---
let ambientPool = [];
let ambientIdx = 0;
let ambientSlot = 0;
let ambientTimer = null;

function showAmbientImage(url) {
  if (!url || !$ambientImgA || !$ambientImgB) return;
  const incoming = ambientSlot === 0 ? $ambientImgA : $ambientImgB;
  const outgoing = ambientSlot === 0 ? $ambientImgB : $ambientImgA;
  ambientSlot = 1 - ambientSlot;
  const pre = new Image();
  pre.onload = () => {
    incoming.src = url;
    incoming.classList.remove('is-active');
    void incoming.offsetWidth;
    incoming.classList.add('is-active');
    outgoing.classList.remove('is-active');
  };
  pre.src = url;
}

function updateAmbientPool(items = []) {
  const urls = [...new Set(
    items
      .map(it => it?.banner || it?.posterLarge || it?.poster)
      .filter(u => typeof u === 'string' && /^https?:\/\//i.test(u))
  )].slice(0, 12);
  if (!urls.length) return;
  const sameFirst = ambientPool[0] === urls[0];
  ambientPool = urls;
  if (!sameFirst) {
    ambientIdx = 0;
    showAmbientImage(ambientPool[0]);
  }
  clearInterval(ambientTimer);
  if (ambientPool.length > 1) {
    ambientTimer = setInterval(() => {
      if (document.hidden || !$modal.hidden) return;
      ambientIdx = (ambientIdx + 1) % ambientPool.length;
      showAmbientImage(ambientPool[ambientIdx]);
    }, 11000);
  }
}

function maybeTriggerInfiniteScroll() {
  if (isLoadingPage || !state.hasNext || $moreWrap.hidden) return;
  if (isAnyModalOpen()) return;
  if (state.view === 'mylist' && !state.search) return;
  if (state.view === 'schedule' && !state.search) return;
  const distToBottom = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
  if (distToBottom < 520) {
    state.page += 1;
    loadPage(true);
  }
}

const infiniteObserver = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) maybeTriggerInfiniteScroll();
  }, { rootMargin: '420px 0px' })
  : null;
if (infiniteObserver && $moreWrap) infiniteObserver.observe($moreWrap);

// --- Персональные рекомендации «Для вас» на основе списков и любимых жанров ---
async function renderForYouView() {
  if (listController) listController.abort();
  listController = new AbortController();
  const { signal } = listController;
  $moreWrap.hidden = true;
  hideState();

  const secEntries = getSectionEntries(state.media);
  const basis = secEntries.length ? secEntries : Object.values(userList);
  if (!basis.length) {
    $grid.innerHTML = '';
    showState(
      'Пока мало данных для рекомендаций',
      'Добавьте хотя бы 2–3 любимых тайтла в списки или загрузите коллекцию с Shikimori — и здесь появятся персональные рекомендации.',
      `<button class="btn-primary" type="button" data-action="open-shiki-import">Импорт с Shikimori</button>
       <button class="btn-secondary" type="button" data-action="go-top">Открыть Топ рейтинга</button>`
    );
    return;
  }

  // Взвешиваем любимые жанры («Любимое», высокие оценки и «Смотрю/Просмотрено» дают максимальный вес)
  const weights = new Map();
  for (const e of basis) {
    if (e.listStatus === 'dropped' && !e.favorite) continue;
    let w = 1;
    if (e.favorite) w += 4.5;
    if (e.userScore >= 8) w += 2.5;
    else if (e.userScore >= 6) w += 1;
    if (e.listStatus === 'completed' || e.listStatus === 'watching') w += 1;
    for (const g of (e.genres || [])) {
      const ru = (g?.ru || g || '').trim();
      if (ru) weights.set(ru, (weights.get(ru) || 0) + w);
    }
  }

  const isRead = isReadMedia(state.media);
  const genreDict = isRead ? MANGA_GENRES : GENRES;
  const rankedGenres = [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([ru]) => genreDict.find(g => g.ru.toLowerCase() === ru.toLowerCase()))
    .filter(Boolean)
    .slice(0, 2);

  $grid.innerHTML = renderSkeletons(12);
  try {
    const reqs = rankedGenres.length
      ? rankedGenres.map(g => fetchCatalogPage({
          media: state.media,
          source: state.source,
          view: 'top',
          page: 1,
          search: '',
          genre: state.source === 'shiki' ? g.id : g.al,
          kind: '',
          season: '',
          minScore: '',
          sort: 'popularity',
        }, signal))
      : [fetchCatalogPage({
          media: state.media,
          source: state.source,
          view: 'top',
          page: 1,
          search: '',
          genre: '',
          kind: '',
          season: '',
          minScore: '',
          sort: 'score',
        }, signal)];

    const pages = await Promise.all(reqs);
    const seen = new Set(Object.keys(userList));
    const picks = [];
    for (const p of pages) {
      for (const it of (p.items || [])) {
        if (seen.has(it.key)) continue;
        seen.add(it.key);
        cardIndex.set(it.key, it);
        picks.push(it);
      }
    }
    picks.sort((a, b) => (b.score || 0) - (a.score || 0));
    const finalList = picks.slice(0, 24);
    if (rankedGenres.length) {
      $headSub.textContent = `Подобрано по вашим любимым жанрам: ${rankedGenres.map(g => g.ru).join(', ')}`;
    }
    if (!finalList.length) {
      $grid.innerHTML = '';
      showState(
        'Вы уже видели почти всё в любимых жанрах!',
        'Попробуйте переключить источник каталога или заглянуть в новинки сезона.',
        '<button class="btn-primary" type="button" data-action="go-ongoing">К новинкам</button>'
      );
      return;
    }
    const html = finalList.map((it, i) => cardHTML(it, false, 'shiki', null, i < 8)).join('');
    if (pendingGridMotion) {
      const m = pendingGridMotion;
      pendingGridMotion = null;
      finalList.slice(0, 8).forEach(it => { if (it.poster) { const p = new Image(); p.src = it.poster; } });
      await flipSwapGridHTML(html, m, signal);
    } else {
      $grid.innerHTML = html;
    }
    observeCatalogChapters();
    updateAmbientPool(finalList);
  } catch (err) {
    if (err.name === 'AbortError') return;
    $grid.innerHTML = '';
    showState(
      'Не удалось подобрать рекомендации',
      err.message,
      '<button class="btn-primary" type="button" data-action="retry">Повторить</button>'
    );
  }
}

async function loadPage(append = false) {
  if (state.view === 'mylist' && !state.search) return renderMyList();
  if (state.view === 'schedule' && !state.search) return renderScheduleView();
  if (state.view === 'foryou' && !state.search) return renderForYouView();
  if (append && isLoadingPage) return;

  if (listController) listController.abort();
  listController = new AbortController();
  const { signal } = listController;
  isLoadingPage = true;

  hideState();
  const smoothFlipSwap = Boolean(!append && pendingGridMotion && !$grid.hidden && $grid.children.length > 0);
  if (!append) {
    $moreWrap.hidden = true;
    clearGridFlipClasses();
    if (smoothFlipSwap) {
      // Держим старые карточки без мигания скелетонов, пока новые грузятся в фоне
      $grid.classList.add('is-flip-waiting');
    } else {
      $grid.innerHTML = renderSkeletons(12);
    }
  } else {
    $more.disabled = true;
    $more.textContent = 'Загрузка следующей страницы…';
  }

  try {
      const data = await fetchCatalogPage({
        media: state.media,
        source: state.source,
        view: state.view,
        page: state.page,
        search: state.search,
        genre: state.genre,
        kind: state.kind,
        season: state.season,
        status: state.status,
        rating: state.rating,
        minScore: state.minScore,
        sort: state.sort,
      }, signal);

      data.items.forEach(it => cardIndex.set(it.key, it));
      if (!append && data.items.length) {
        updateAmbientPool(data.items);
        if (!state.search && state.page === 1 && !state.genre && !state.kind && !state.season && !state.minScore) {
          setTimeout(() => prefetchOtherSources({ media: state.media, source: state.source, view: state.view }), 1200);
        }
      }
      if (data.items.length) {
        const html = data.items.map((it, i) => cardHTML(it, false, 'shiki', null, !append && i < 8)).join('');
        if (!append && pendingGridMotion) {
          const motion = pendingGridMotion;
          pendingGridMotion = null;
          // Предзагружаем первые постеры во время анимации выхода, чтобы новые карточки появлялись сразу чёткими
          data.items.slice(0, 8).forEach(it => { const p = new Image(); p.src = it.poster; });
          await flipSwapGridHTML(html, motion, signal);
        } else if (!append) {
          clearGridFlipClasses();
          $grid.innerHTML = html;
        } else {
          $grid.insertAdjacentHTML('beforeend', html);
        }
        observeCatalogChapters();
      } else if (!append) {
        pendingGridMotion = null;
        clearGridFlipClasses();
        $grid.innerHTML = '';
        const isNarrowTab = ['ongoing', 'season', 'anons'].includes(state.view);
        const curViews = getViewsForMedia(state.media);
        if (state.minScore && isNarrowTab) {
          showState(
            `В разделе «${curViews[state.view]?.label || state.view}» нет тайтлов с оценкой ${state.minScore}★`,
            'Такие оценки встречаются среди уже вышедших тайтлов. Можно сразу поискать эту оценку по всему разделу.',
            `<button class="btn-primary" type="button" data-action="search-all-catalog">Показать ${esc(state.minScore)}★ по всему разделу</button>
             <button class="btn-secondary" type="button" data-action="reset-all">Сбросить фильтры</button>`
          );
        } else {
          showState(
            'Ничего не найдено',
            'Попробуйте изменить запрос или ослабить фильтры (жанр, сезон, оценку).',
            '<button class="btn-secondary" type="button" data-action="reset-all">Сбросить фильтры</button>'
          );
        }
      }
    state.hasNext = data.hasNext;
    $moreWrap.hidden = !state.hasNext;
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (!append) $grid.innerHTML = '';
    $moreWrap.hidden = true;
    const altBtns = [
      state.source !== 'shiki' ? '<button class="btn-secondary" type="button" data-action="switch-source" data-target-source="shiki">Shikimori RU</button>' : '',
      state.source !== 'anilist' ? '<button class="btn-secondary" type="button" data-action="switch-source" data-target-source="anilist">AniList (резерв)</button>' : '',
      state.source !== 'kitsu' ? '<button class="btn-secondary" type="button" data-action="switch-source" data-target-source="kitsu">Kitsu (резерв)</button>' : '',
    ].filter(Boolean).join('');
    showState(
      'Не удалось загрузить каталог',
      `${err.message} При сбое сети можно переключиться на резервный источник.`,
      `<button class="btn-primary" type="button" data-action="retry">Повторить</button>${altBtns}`
    );
  } finally {
    isLoadingPage = false;
    $more.disabled = false;
    $more.textContent = 'Загрузить ещё';
    if (state.hasNext && !$moreWrap.hidden) {
      requestAnimationFrame(maybeTriggerInfiniteScroll);
    }
  }
}

function reloadCatalog(updateUrl = true) {
  if (sharedViewState.active) exitSharedView(false);
  state.page = 1;
  renderTabs();
  updateHeading();
  renderSourceUI();
  if (updateUrl) syncHash(activeDetail?.key || null);
  loadPage(false);
}

function updateCardEpReviewBadge(key) {
  if (!key) return;
  const stats = getEpisodeReviewStats(key);
  const card = $grid.querySelector(`article.card[data-card-key="${CSS.escape(key)}"]`);
  if (card) {
    const badge = card.querySelector('.prog-ep-rev-badge');
    if (badge) {
      if (stats.count) {
        badge.hidden = false;
        badge.textContent = stats.avgScore ? `★ ${stats.avgScore}` : String(stats.count);
        badge.title = stats.avgScore ? `Средняя оценка: ${stats.avgScore} (${stats.count} зап.)` : `Записей: ${stats.count}`;
      } else {
        badge.hidden = true;
        badge.textContent = '';
      }
    }
  }
  const modalCount = document.getElementById('m-ep-rev-count');
  if (modalCount && activeDetail?.key === key) {
    if (stats.count) {
      modalCount.hidden = false;
      modalCount.textContent = String(stats.count);
    } else {
      modalCount.hidden = true;
      modalCount.textContent = '';
    }
  }
}

// --- Обновление прогресса и бейджей на карточке НА МЕСТЕ (без перерисовки сетки и дёрганья!) ---
function updateCardProgressInPlace(key) {
  const entry = getListEntry(key);
  if (!entry) return false;
  const card = $grid.querySelector(`article.card[data-card-key="${CSS.escape(key)}"]`);
  if (!card) return false;
  const value = card.querySelector('[data-ep-value]');
  if (value && document.activeElement !== value) value.value = String(entry.watchedEp || 0);
  const limit = progressLimit(entry);
  const total = card.querySelector('.prog-total');
  if (total) total.textContent = ` · ${progressLimitLabel(entry)}`;
  updateCardEpReviewBadge(key);
  if (isReadMedia(entry.mediaType)) updateChapterBadges(card, entry);
  const episodes = card.querySelector('.card-episodes');
  if (episodes) episodes.textContent = animeEpisodeLabel(entry);
  const minus = card.querySelector('[data-ep-delta="-1"]');
  const plus = card.querySelector('[data-ep-delta="1"]');
  if (minus) minus.disabled = !(entry.watchedEp > 0);
  if (plus) plus.disabled = limit === null || entry.watchedEp >= limit;

  // Обновляем подтянутые метаданные (рейтинг, формат, сезон, жанры, кнопка уведомлений) без перерисовки сетки
  const posterWrap = card.querySelector('.poster-wrap');
  if (posterWrap && entry.score) {
    let badge = posterWrap.querySelector('.badge-score');
    if (!badge) {
      badge = document.createElement('span');
      posterWrap.appendChild(badge);
    }
    badge.className = `badge-score ${entry.score >= 8 ? 'high' : entry.score >= 6.8 ? 'mid' : 'low'}`;
    badge.textContent = `★ ${Number(entry.score).toFixed(1)}`;
  }
  const metaWrap = card.querySelector('.card-meta');
  if (metaWrap) {
    if (entry.score) {
      let pill = metaWrap.querySelector('.list-score-pill');
      if (!pill) {
        pill = document.createElement('span');
        metaWrap.prepend(pill);
      }
      pill.className = `list-score-pill ${entry.score >= 8 ? 'high' : entry.score >= 6.8 ? 'mid' : 'low'}`;
      pill.textContent = `★ ${Number(entry.score).toFixed(1)}`;
    }
    const metaText = metaWrap.querySelector('.card-meta-text');
    if (metaText) {
      const cleanFormat = LIB_GENERIC_FORMATS.has(entry.format || '') ? '' : entry.format;
      const str = [cleanFormat, entry.seasonRu].filter(Boolean).join(' · ') || entry.statusRu || '';
      if (str) metaText.textContent = str;
    }
  }
  const cardBody = card.querySelector('.card-body');
  if (cardBody) {
    const titleEl = cardBody.querySelector('.card-title');
    if (titleEl && state.view === 'mylist' && state.source === 'shiki' && entry.titleRu) {
      titleEl.textContent = entry.titleRu;
    }
    if (Array.isArray(entry.genres) && entry.genres.length) {
      let gEl = cardBody.querySelector('.card-genres');
      if (!gEl) {
        gEl = document.createElement('span');
        gEl.className = 'card-genres';
        cardBody.appendChild(gEl);
      }
      gEl.textContent = entry.genres.map(g => g.ru || g).filter(Boolean).slice(0, 3).join(' • ');
    }
  }
  const notifyHost = card.querySelector('[data-mylist-notify]');
  if (notifyHost) notifyHost.innerHTML = notificationButton(entry, entry);

  const infoEl = card.querySelector('.prog-info');
  if (infoEl) {
    let rateEl = infoEl.querySelector('.prog-rate');
    if (entry.userScore) {
      if (!rateEl) {
        rateEl = document.createElement('span');
        rateEl.className = 'prog-rate';
        infoEl.appendChild(rateEl);
      }
      rateEl.textContent = `Оценка: ★ ${entry.userScore}`;
    } else if (rateEl) {
      rateEl.remove();
    }
  }
  return true;
}

function saveCardProgress(key, value) {
  const entry = getListEntry(key);
  if (!entry) return;
  const updated = setListProgress(entry, value);
  if (updated !== entry && state.view === 'mylist' && !sharedViewState.active && !matchesListProgress(updated, $mylistProgress.value)) {
    renderMyList();
    return;
  }
  updateCardProgressInPlace(key);
}

function readProgressInput(input) {
  return /^\d+$/.test(input.value.trim()) ? Number(input.value.trim()) : NaN;
}

$grid.addEventListener('focusin', event => {
  if (event.target.matches('[data-ep-value]')) event.target.select();
});

$grid.addEventListener('focusout', event => {
  const input = event.target;
  if (input.matches('[data-ep-value]')) saveCardProgress(input.dataset.epValue, readProgressInput(input));
});

$grid.addEventListener('keydown', event => {
  const input = event.target;
  if (!input.matches('[data-ep-value]')) return;
  const entry = getListEntry(input.dataset.epValue);
  if (!entry) return;
  if (event.key === 'Enter' || event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') input.value = String(entry.watchedEp || 0);
    input.blur();
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    const current = readProgressInput(input);
    const start = Number.isSafeInteger(current) ? current : Number(entry.watchedEp) || 0;
    saveCardProgress(input.dataset.epValue, start + (event.key === 'ArrowUp' ? 1 : -1));
    input.value = String(getListEntry(input.dataset.epValue)?.watchedEp || 0);
  }
});

// --- Обновление всех бейджей списка на карточках ---
const FAV_HEART_SVG = '<svg class="fav-mini-heart" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';

function refreshCardStatusUI(key, { inPlaceOnly = false } = {}) {
  const entry = getListEntry(key);
  const st = entry?.listStatus || '';
  const isFav = Boolean(entry?.favorite);
  const mt = entry?.mediaType || cardIndex.get(key)?.mediaType || 'anime';
  const isRead = isReadMedia(mt);
  const stShort = st ? getStatusLabel(st, isRead, true) : '';
  const stFull = st ? getStatusLabel(st, isRead, false) : '';
  const customNames = !st && !isFav
    ? getCustomLists().filter(cl => cl.items.includes(key)).map(cl => cl.name)
    : [];
  const quickClass = st ? `st-${st}` : (isFav ? 'st-favorite' : (customNames.length ? 'st-custom' : ''));
  const customShort = customNames.length > 1 ? `${customNames[0]} +${customNames.length - 1}` : (customNames[0] || '');
  const quickText = st ? stShort : (isFav ? 'Любимое' : (customShort || '+ В список'));
  const quickTitle = st
    ? `В списке: ${stFull}${isFav ? ' · Любимое' : ''}`
    : (isFav ? 'В списке: Любимое (нажмите, чтобы изменить)' : (customNames.length ? `Категория: ${customNames.join(', ')} (нажмите, чтобы изменить)` : 'Выбрать статус и добавить в список'));
  document.querySelectorAll(`[data-quick-list="${CSS.escape(key)}"]`).forEach(btn => {
    btn.className = `list-quick-btn ${quickClass} ${isFav ? 'is-fav' : ''}`;
    btn.innerHTML = `${isFav ? FAV_HEART_SVG : ''}<span>${esc(quickText)}</span>`;
    btn.title = quickTitle;
  });
  const host = $grid.querySelector(`[data-card-key="${CSS.escape(key)}"] [data-mylist-notify]`);
  if (host) host.innerHTML = notificationButton(entry || cardIndex.get(key), entry);
  if (inPlaceOnly) {
    updateCardProgressInPlace(key);
    return;
  }
  updateNotifBadge();
  if (!$notifModal.hidden) renderNotifModal();
  renderTabs();
  if (state.view === 'mylist' && !state.search && !sharedViewState.active) renderMyList();
  if (sharedViewState.active) renderSharedGrid();
}

// --- Обработчики навигации и фильтров ---
$tabs.addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  const nextView = btn.dataset.view;
  if (!state.search && state.view === nextView) return;
  const tabKeys = Object.keys(getViewsForMedia(state.media));
  const prevIdx = tabKeys.indexOf(state.view);
  const nextIdx = tabKeys.indexOf(nextView);
  const dir = nextIdx < prevIdx ? 'prev' : 'next';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  pendingGridMotion = (!reduced && nextView !== 'schedule') ? pickTabMotion(dir) : null;
  state.search = '';
  $q.value = '';
  syncSearchUI();
  state.view = nextView;
  reloadCatalog();
});

$listSubtabs.addEventListener('click', e => {
  const delBtn = e.target.closest('[data-del-custom-list]');
  if (delBtn) {
    const id = delBtn.dataset.delCustomList;
    const cl = getCustomListById(id);
    if (!cl) return;
    openConfirmDialog({
      steps: [
        {
          badge: 'Удаление списка',
          title: `Удалить список «${cl.name}»?`,
          desc: 'Тайтлы останутся в «Моих списках», удалится только эта пользовательская подборка.',
          okLabel: 'Удалить список',
        },
      ],
      onConfirm: () => {
        deleteCustomList(id);
        if (state.listTab === `custom:${id}`) {
          state.listTab = 'all';
          customListPickerOpen = false;
          syncHash();
        }
        renderMyList();
        showToast(`Список «${cl.name}» удалён`);
      },
    });
    return;
  }
  if (e.target.closest('#add-custom-list-btn')) {
    customListCreatorOpen = !customListCreatorOpen;
    if ($customListCreator) {
      $customListCreator.hidden = !customListCreatorOpen;
      if (customListCreatorOpen) {
        if ($customListName) $customListName.value = '';
        $customListName?.focus();
      }
    }
    renderListSubtabs();
    return;
  }
  const btn = e.target.closest('.subtab[data-subtab]');
  if (!btn) return;
  customListPickerOpen = false;
  customListPickerQuery = '';
  state.listTab = btn.dataset.subtab;
  syncHash();
  renderMyList();
});

$mylistTierlistBtn?.addEventListener('click', () => {
  customListPickerOpen = false;
  customListPickerQuery = '';
  state.listTab = 'tierlist';
  syncHash();
  renderMyList();
});

$customListCreator?.addEventListener('submit', e => {
  e.preventDefault();
  const res = createCustomList($customListName?.value || '');
  if (res?.error) {
    showToast(res.error);
    $customListName?.focus();
    return;
  }
  customListCreatorOpen = false;
  customListPickerOpen = true;
  customListPickerQuery = '';
  if ($customListName) $customListName.value = '';
  state.listTab = `custom:${res.list.id}`;
  syncHash();
  renderMyList();
  showToast(`Создан список «${res.list.name}»`);
});

$customListCancel?.addEventListener('click', () => {
  customListCreatorOpen = false;
  if ($customListCreator) $customListCreator.hidden = true;
  renderListSubtabs();
});

$customListToolbar?.addEventListener('click', e => {
  if (e.target.closest('#custom-list-add-btn')) {
    customListPickerOpen = !customListPickerOpen;
    customListPickerQuery = '';
    renderMyList();
    if (customListPickerOpen) document.getElementById('custom-list-picker-search')?.focus();
    return;
  }
  const pickBtn = e.target.closest('[data-cl-pick]');
  if (pickBtn && state.listTab.startsWith('custom:')) {
    const id = state.listTab.slice(7);
    const key = pickBtn.dataset.clPick;
    const item = userList[key] || cardIndex.get(key) || key;
    const res = toggleTitleInCustomList(id, item);
    if (res.list) {
      renderMyList();
      if (customListPickerOpen) {
        const s = document.getElementById('custom-list-picker-search');
        if (s) s.focus();
      }
    }
  }
});

$customListToolbar?.addEventListener('input', e => {
  if (e.target?.id !== 'custom-list-picker-search') return;
  const pos = e.target.selectionStart;
  customListPickerQuery = e.target.value;
  renderMyList();
  const next = document.getElementById('custom-list-picker-search');
  if (next) {
    next.focus();
    if (pos !== null) try { next.setSelectionRange(pos, pos); } catch {}
  }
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
  state.status = '';
  state.rating = '';
  state.minScore = '';
  state.sort = 'default';
  $q.value = '';
  $fGenre.value = '';
  $fKind.value = '';
  $fSeason.value = '';
  if ($fStatus) $fStatus.value = '';
  if ($fRating) $fRating.value = '';
  renderStarPicker();
  $fSort.value = 'default';
  syncSearchUI();
  reloadCatalog();
}

function syncSearchUI() {
  const hasVal = $q.value.length > 0;
  const action = hasVal ? 'Очистить поиск' : 'Свернуть поиск';
  $searchClose.title = action;
  $searchClose.setAttribute('aria-label', action);
  $qKbd.style.display = hasVal ? 'none' : '';
}

let searchTimer = null;
$q.addEventListener('input', () => {
  syncSearchUI();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (state.view === 'mylist' && state.listTab !== 'tierlist' && !sharedViewState.active) {
      $mylistSearch.value = $q.value.trim().slice(0, 120);
      renderMyList();
      return;
    }
    state.search = $q.value.trim();
    reloadCatalog();
  }, 360);
});

$searchClose.addEventListener('click', () => {
  clearTimeout(searchTimer);
  if (!$q.value && !state.search) {
    setSearchOpen(false, { focus: false });
    $searchToggle.focus();
    return;
  }
  $q.value = '';
  if (state.view === 'mylist') $mylistSearch.value = '';
  state.search = '';
  syncSearchUI();
  reloadCatalog();
  $q.focus();
});

$fGenre.addEventListener('change', () => { state.genre = $fGenre.value; reloadCatalog(); });
$fKind.addEventListener('change', () => { state.kind = $fKind.value; reloadCatalog(); });
$fSeason.addEventListener('change', () => { state.season = $fSeason.value; reloadCatalog(); });
$fStatus?.addEventListener('change', () => { state.status = $fStatus.value; reloadCatalog(); });
$fRating?.addEventListener('change', () => { state.rating = $fRating.value; reloadCatalog(); });
$fSort.addEventListener('change', () => { state.sort = $fSort.value; reloadCatalog(); });
$fReset.addEventListener('click', () => resetAllFilters(state.view));

$more.addEventListener('click', () => { state.page += 1; loadPage(true); });

$stateActions.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'retry') loadPage(state.page > 1);
  if (act === 'switch-source') {
    const target = btn.dataset.targetSource || (state.source === 'shiki' ? 'anilist' : 'shiki');
    setSource(target);
  }
  if (act === 'go-ongoing') { state.view = 'ongoing'; reloadCatalog(); }
  if (act === 'go-top') { state.view = 'top'; reloadCatalog(); }
  if (act === 'open-shiki-import') openShikiImportModal();
  if (act === 'search-all-catalog') { state.view = 'popular'; reloadCatalog(); }
  if (act === 'reset-all') resetAllFilters(state.view);
  if (act === 'open-custom-picker') {
    customListPickerOpen = true;
    renderMyList();
    document.getElementById('custom-list-picker-search')?.focus();
  }
});

// --- Аккаунт, полноэкранный профиль и облачная синхронизация (Firebase) ---
function formatSpentTime(totalMins) {
  const m = Math.max(0, Math.round(totalMins || 0));
  if (m === 0) return '0 ч.';
  if (m < 60) return `${m} мин.`;
  const totalHours = Math.round(m / 60);
  if (totalHours < 24) return `${totalHours} ч.`;
  const days = Math.floor(totalHours / 24);
  const hrs = totalHours % 24;
  return hrs ? `${days} д. ${hrs} ч.` : `${days} д.`;
}

function computeUserStats(mediaFilter = 'all') {
  const allEntries = Object.values(userList);
  const mediaCounts = { all: allEntries.length, anime: 0, manga: 0, manhwa: 0, manhua: 0, ranobe: 0 };
  for (const e of allEntries) {
    const mt = e.mediaType || 'anime';
    mediaCounts[mt] = (mediaCounts[mt] || 0) + 1;
  }
  const entries = mediaFilter === 'all'
    ? allEntries
    : allEntries.filter(e => (e.mediaType || 'anime') === mediaFilter);
  const count = entries.length;
  let eps = 0;
  let totalMins = 0;
  let ratedSum = 0;
  let ratedCnt = 0;
  let watching = 0;
  let completed = 0;
  let planned = 0;
  let favorites = 0;
  const genreCounts = new Map();

  for (const e of entries) {
    const mt = e.mediaType || 'anime';
    const isRead = isReadMedia(mt);
    const watched = Number(e.watchedEp) || (e.listStatus === 'completed' && Number(e.episodes) ? Number(e.episodes) : 0);
    eps += Number(e.watchedEp) || 0;
    if (watched > 0) {
      if (isRead) {
        totalMins += watched * 5; // ~5 минут на главу
      } else {
        const epDur = Number(e.duration) || (e.format === 'Фильм' ? 95 : 24);
        totalMins += watched * epDur;
      }
    }
    if (e.userScore) { ratedSum += Number(e.userScore); ratedCnt += 1; }
    if (e.listStatus === 'watching') watching++;
    if (e.listStatus === 'completed') completed++;
    if (e.listStatus === 'planned') planned++;
    if (e.favorite) favorites++;
    for (const g of (e.genres || [])) {
      const name = g?.ru || g;
      if (name) genreCounts.set(name, (genreCounts.get(name) || 0) + 1);
    }
  }
  const topGenres = [...genreCounts.entries()]
    .sort((a, b) => (b[1] - a[1]) || String(a[0]).localeCompare(String(b[0]), 'ru'))
    .slice(0, 40);
  const all = [...entries].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));

  return {
    mediaCounts,
    count,
    watching,
    completed,
    planned,
    favorites,
    eps,
    timeText: formatSpentTime(totalMins),
    avg: ratedCnt ? (ratedSum / ratedCnt).toFixed(1) : 0,
    topGenres,
    all,
  };
}

// Сжатие выбранного фото с устройства с сохранением пропорций (чтобы можно было двигать положение!)
function compressImageFile(file, maxDim = 360, quality = 0.84) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      return reject(new Error('Выберите файл изображения (JPG, PNG, WebP).'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Файл изображения повреждён.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const outW = Math.max(1, Math.round(img.width * scale));
        const outH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// --- Интерактивный выбор области (кадрирование прямо внутри рамки) для аватара и баннера ---
const cropState = {
  mode: 'avatar', // 'avatar' | 'banner'
  imgEl: null,
  sourceToSave: null,
  stageW: 0,
  stageH: 0,
  frameW: 0,
  frameH: 0,
  natW: 0,
  natH: 0,
  baseScale: 1,
  zoom: 1,
  offX: 0,
  offY: 0,
  dragging: false,
  startX: 0,
  startY: 0,
  startOffX: 0,
  startOffY: 0,
  canExportCanvas: true,
};

function clampCropOffsets() {
  const dispW = cropState.natW * cropState.baseScale * cropState.zoom;
  const dispH = cropState.natH * cropState.baseScale * cropState.zoom;
  const maxX = Math.max(0, (dispW - cropState.frameW) / 2);
  const maxY = Math.max(0, (dispH - cropState.frameH) / 2);
  cropState.offX = Math.max(-maxX, Math.min(maxX, cropState.offX));
  cropState.offY = Math.max(-maxY, Math.min(maxY, cropState.offY));
}

function renderCropTransform() {
  if (!cropState.natW || !cropState.natH) return;
  clampCropOffsets();
  const dispW = cropState.natW * cropState.baseScale * cropState.zoom;
  const dispH = cropState.natH * cropState.baseScale * cropState.zoom;
  const left = cropState.stageW / 2 + cropState.offX - dispW / 2;
  const top = cropState.stageH / 2 + cropState.offY - dispH / 2;
  $cropImg.style.width = `${dispW}px`;
  $cropImg.style.height = `${dispH}px`;
  $cropImg.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  $cropZoom.value = cropState.zoom.toFixed(2);
  $cropZoomVal.textContent = `${Math.round(cropState.zoom * 100)}%`;
}

function setCropZoom(nextZoom) {
  const prev = cropState.zoom || 1;
  const clamped = Math.max(1, Math.min(3, nextZoom));
  const ratio = clamped / prev;
  cropState.zoom = clamped;
  cropState.offX *= ratio;
  cropState.offY *= ratio;
  renderCropTransform();
}

function closeCropModal() {
  $cropModal.hidden = true;
  cropState.dragging = false;
  cropState.imgEl = null;
  cropState.sourceToSave = null;
  $cropStage.classList.remove('is-dragging');
  $cropImg.removeAttribute('src');
}

function openCropModal(mode, imgSrc, sourceToSave = null, initialView = null) {
  if (!imgSrc) return;
  cropState.mode = mode === 'banner' ? 'banner' : 'avatar';
  cropState.sourceToSave = sourceToSave || imgSrc;
  cropState.canExportCanvas = true;
  cropState.zoom = 1;
  cropState.offX = 0;
  cropState.offY = 0;

  $cropTitle.textContent = cropState.mode === 'banner' ? 'Выберите область баннера' : 'Выберите область аватара';
  $cropSub.textContent = 'Перетащите фото прямо внутри рамки, чтобы выбрать нужный фрагмент, и при желании приблизьте.';
  $cropStage.className = `crop-stage ${cropState.mode === 'banner' ? 'mode-banner' : 'mode-avatar'}`;
  $cropFrame.className = `crop-frame ${cropState.mode === 'banner' ? 'is-banner' : 'is-circle'}`;

  $cropModal.hidden = false;

  const stageW = $cropStage.clientWidth || (cropState.mode === 'banner' ? 560 : 340);
  const stageH = $cropStage.clientHeight || (cropState.mode === 'banner' ? 300 : 340);
  let frameW;
  let frameH;
  if (cropState.mode === 'banner') {
    const ratio = 1280 / 376;
    frameW = Math.round(stageW * 0.88);
    frameH = Math.round(frameW / ratio);
    if (frameH > stageH * 0.78) {
      frameH = Math.round(stageH * 0.78);
      frameW = Math.round(frameH * ratio);
    }
  } else {
    const side = Math.round(Math.min(stageW, stageH) * 0.74);
    frameW = side;
    frameH = side;
  }

  cropState.stageW = stageW;
  cropState.stageH = stageH;
  cropState.frameW = frameW;
  cropState.frameH = frameH;
  $cropFrame.style.width = `${frameW}px`;
  $cropFrame.style.height = `${frameH}px`;

  const initLoaded = (img, allowCanvas) => {
    cropState.imgEl = img;
    cropState.canExportCanvas = allowCanvas;
    cropState.natW = img.naturalWidth || 1;
    cropState.natH = img.naturalHeight || 1;
    cropState.baseScale = Math.max(frameW / cropState.natW, frameH / cropState.natH);
    const savedZoom = Math.max(1, Math.min(3, Number(initialView?.zoom) || 1));
    cropState.zoom = savedZoom;
    const dispW = cropState.natW * cropState.baseScale * savedZoom;
    const dispH = cropState.natH * cropState.baseScale * savedZoom;
    const maxX = Math.max(0, (dispW - frameW) / 2);
    const maxY = Math.max(0, (dispH - frameH) / 2);
    cropState.offX = (Number(initialView?.normX) || 0) * maxX;
    cropState.offY = (Number(initialView?.normY) || 0) * maxY;
    $cropImg.src = img.src;
    renderCropTransform();
  };

  const probe = new Image();
  const skipCorsProbe = /shikimori\.(io|one)/i.test(imgSrc);
  if (/^https?:\/\//i.test(imgSrc) && !skipCorsProbe) probe.crossOrigin = 'anonymous';
  probe.onload = () => initLoaded(probe, !skipCorsProbe);
  probe.onerror = () => {
    if (probe.crossOrigin) {
      const fallbackImg = new Image();
      fallbackImg.onload = () => initLoaded(fallbackImg, false);
      fallbackImg.onerror = () => {
        closeCropModal();
        showToast('Не удалось открыть изображение для выбора области.');
      };
      fallbackImg.src = imgSrc;
    } else {
      closeCropModal();
      showToast('Не удалось открыть изображение для выбора области.');
    }
  };
  probe.src = imgSrc;
}

$cropStage.addEventListener('pointerdown', e => {
  if (!cropState.imgEl) return;
  e.preventDefault();
  cropState.dragging = true;
  cropState.startX = e.clientX;
  cropState.startY = e.clientY;
  cropState.startOffX = cropState.offX;
  cropState.startOffY = cropState.offY;
  $cropStage.setPointerCapture(e.pointerId);
  $cropStage.classList.add('is-dragging');
});

$cropStage.addEventListener('pointermove', e => {
  if (!cropState.dragging) return;
  cropState.offX = cropState.startOffX + (e.clientX - cropState.startX);
  cropState.offY = cropState.startOffY + (e.clientY - cropState.startY);
  renderCropTransform();
});

const stopCropDrag = () => {
  if (!cropState.dragging) return;
  cropState.dragging = false;
  $cropStage.classList.remove('is-dragging');
};
$cropStage.addEventListener('pointerup', stopCropDrag);
$cropStage.addEventListener('pointercancel', stopCropDrag);

$cropStage.addEventListener('wheel', e => {
  if (!cropState.imgEl) return;
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.09 : 0.92;
  setCropZoom(cropState.zoom * factor);
}, { passive: false });

$cropZoom.addEventListener('input', () => setCropZoom(Number($cropZoom.value) || 1));
$cropZoomOut.addEventListener('click', () => setCropZoom(cropState.zoom - 0.15));
$cropZoomIn.addEventListener('click', () => setCropZoom(cropState.zoom + 0.15));
$cropReset.addEventListener('click', () => {
  cropState.zoom = 1;
  cropState.offX = 0;
  cropState.offY = 0;
  renderCropTransform();
});

$cropCancel.addEventListener('click', closeCropModal);
$cropClose.addEventListener('click', closeCropModal);
$cropModal.addEventListener('click', e => { if (e.target === $cropModal) closeCropModal(); });

$cropApply.addEventListener('click', () => {
  if (!cropState.imgEl) return;
  const isBanner = cropState.mode === 'banner';
  const totalScale = cropState.baseScale * cropState.zoom;
  const dispW = cropState.natW * totalScale;
  const dispH = cropState.natH * totalScale;
  const imgLeft = cropState.stageW / 2 + cropState.offX - dispW / 2;
  const imgTop = cropState.stageH / 2 + cropState.offY - dispH / 2;
  const frameX = (cropState.stageW - cropState.frameW) / 2;
  const frameY = (cropState.stageH - cropState.frameH) / 2;

  const sx = (frameX - imgLeft) / totalScale;
  const sy = (frameY - imgTop) / totalScale;
  const sw = cropState.frameW / totalScale;
  const sh = cropState.frameH / totalScale;

  const outW = isBanner ? 1280 : 320;
  const outH = isBanner ? 376 : 320;

  let croppedUrl = null;
  if (cropState.canExportCanvas) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(cropState.imgEl, sx, sy, sw, sh, 0, 0, outW, outH);
      croppedUrl = canvas.toDataURL('image/jpeg', isBanner ? 0.82 : 0.86);
    } catch {
      croppedUrl = null;
    }
  }

  if (croppedUrl) {
    const maxX = Math.max(0, (dispW - cropState.frameW) / 2);
    const maxY = Math.max(0, (dispH - cropState.frameH) / 2);
    const normX = maxX > 0 ? cropState.offX / maxX : 0;
    const normY = maxY > 0 ? cropState.offY / maxY : 0;
    if (cropState.sourceToSave) {
      saveCropMeta(cropState.mode, {
        src: cropState.sourceToSave,
        zoom: cropState.zoom,
        normX,
        normY,
      });
    }
    if (isBanner) {
      setProfilePatch({ banner: croppedUrl, bannerPos: 50, showBanner: true });
      showToast('Область баннера сохранена!');
    } else {
      setProfilePatch({ avatar: croppedUrl, avatarPosX: 50, avatarPosY: 50, avatarZoom: 1, avatarRect: null });
      showToast('Область аватара сохранена!');
    }
  } else {
    // Точный расчёт области обрезки в долях исходного изображения (работает без CORS!)
    const maxX = Math.max(0, (dispW - cropState.frameW) / 2);
    const maxY = Math.max(0, (dispH - cropState.frameH) / 2);
    const normX = maxX > 0 ? cropState.offX / maxX : 0;
    const normY = maxY > 0 ? cropState.offY / maxY : 0;
    const px = maxX > 0 ? Math.round(((maxX - cropState.offX) / (2 * maxX)) * 100) : 50;
    const py = maxY > 0 ? Math.round(((maxY - cropState.offY) / (2 * maxY)) * 100) : 50;
    const fx = Math.max(0, Math.min(1, sx / cropState.natW));
    const fy = Math.max(0, Math.min(1, sy / cropState.natH));
    const fw = Math.max(0.05, Math.min(1, sw / cropState.natW));
    const fh = Math.max(0.05, Math.min(1, sh / cropState.natH));
    if (cropState.sourceToSave) {
      saveCropMeta(cropState.mode, {
        src: cropState.sourceToSave,
        zoom: cropState.zoom,
        normX,
        normY,
      });
    }
    if (isBanner) {
      setProfilePatch({ bannerPos: py });
      showToast('Положение баннера обновлено!');
    } else {
      setProfilePatch({
        avatarPosX: px,
        avatarPosY: py,
        avatarZoom: cropState.zoom,
        avatarRect: { fx, fy, fw, fh },
      });
      showToast('Область аватара обновлена!');
    }
  }

  closeCropModal();
  updateAuthUI();
});

const DEFAULT_USER_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"></circle><path d="M5 20a7 7 0 0 1 14 0"></path></svg>';

// Подсказка о сессии: позволяет сразу показать профиль после перезагрузки, без мигания «Войти»
const SESSION_HINT_KEY = 'aninovinki_session_hint';
function readSessionHint() {
  try {
    const raw = localStorage.getItem(SESSION_HINT_KEY);
    if (!raw) return null;
    const h = JSON.parse(raw);
    if (!h || typeof h.uid !== 'string' || !h.uid) return null;
    return {
      uid: h.uid,
      email: typeof h.email === 'string' ? h.email : '',
      displayName: typeof h.displayName === 'string' ? h.displayName : 'Пользователь',
      photoURL: typeof h.photoURL === 'string' && /^https:\/\//.test(h.photoURL) ? h.photoURL : '',
    };
  } catch {
    return null;
  }
}
function clearSessionHint() {
  try { localStorage.removeItem(SESSION_HINT_KEY); } catch {}
}
function saveSessionHint(st) {
  if (st?.user) {
    try {
      const { uid, email, displayName, photoURL } = st.user;
      localStorage.setItem(SESSION_HINT_KEY, JSON.stringify({ uid, email, displayName, photoURL }));
    } catch {}
  } else if (st && st.sync !== 'error') {
    clearSessionHint();
  }
}

function updateAuthUI() {
  applyAccent(userProfile.accent);
  applyDensity(userProfile.density);
  applyCardSize(userProfile.cardSize);
  const u = authState.user;
  if (u) {
    const label = userProfile.nickname || u.displayName || 'Профиль';
    $accAvatar.innerHTML = renderAvatarInner(userProfile, u);
    $accLabel.textContent = label;
  } else {
    $accAvatar.innerHTML = DEFAULT_USER_SVG;
    // Пока Firebase не ответил — не показываем «Войти», чтобы не было мигания при перезагрузке
    $accountBtn.classList.toggle('is-auth-pending', !authResolved);
    $accLabel.textContent = authResolved ? 'Войти' : '';
  }
  if (u) $accountBtn.classList.remove('is-auth-pending');
  if (!$authModal.hidden) renderAuthModal();
}

function renderAuthModal() {
  const prevScroll = $authModal.scrollTop;
  const stats = computeUserStats(profileFilter.media || 'all');
  if (authState.user) authTab = 'profile';
  const isFullProfile = Boolean(authState.user || authTab === 'profile');
  $authModal.classList.toggle('is-full-profile', isFullProfile);

  $authBody.innerHTML = renderAuthModalHTML(authState, authTab, stats, userProfile, editingProfile, profileFilter);
  if (prevScroll > 0) $authModal.scrollTop = prevScroll;

  const $err = document.getElementById('auth-error');
  const showAuthErr = msg => {
    if (!$err) return;
    $err.textContent = msg;
    $err.hidden = false;
  };

  $authBody.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      authTab = btn.dataset.authTab;
      editingProfile = false;
      renderAuthModal();
    });
  });

  document.getElementById('pers-toggle-edit')?.addEventListener('click', () => {
    editingProfile = !editingProfile;
    renderAuthModal();
  });
  document.getElementById('profile-hero-banner')?.addEventListener('click', e => {
    const url = e.currentTarget?.dataset.openBanner;
    if (url) openLightbox([{ originalUrl: url, label: 'Шапка профиля в полном размере' }], 0);
  });
  const closeEditor = () => { editingProfile = false; renderAuthModal(); };
  document.getElementById('pers-cancel-2')?.addEventListener('click', closeEditor);

  // Загрузка аватара и интерактивный выбор области прямо в рамке
  document.getElementById('pers-avatar-file')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const srcDataUrl = await compressImageFile(file, 1000, 0.86);
      openCropModal('avatar', srcDataUrl, srcDataUrl, null);
    } catch (err) {
      showToast(err.message);
    }
  });
  document.getElementById('pers-avatar-crop')?.addEventListener('click', async () => {
    const saved = await getCropMeta('avatar');
    const src = saved?.src || userProfile.avatar;
    if (src) openCropModal('avatar', src, src, saved);
  });
  document.getElementById('pers-avatar-clear')?.addEventListener('click', () => {
    clearCropMeta('avatar');
    setProfilePatch({ avatar: '', avatarPosX: 50, avatarPosY: 50, avatarZoom: 1, avatarRect: null });
    updateAuthUI();
    showToast('Фото аватара удалено');
  });

  // Загрузка шапки-баннера профиля и интерактивный выбор области прямо в рамке
  document.getElementById('pers-banner-file')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const srcDataUrl = await compressImageFile(file, 1400, 0.82);
      openCropModal('banner', srcDataUrl, srcDataUrl, null);
    } catch (err) {
      showToast(err.message);
    }
  });
  document.getElementById('pers-banner-crop')?.addEventListener('click', async () => {
    const saved = await getCropMeta('banner');
    const src = saved?.src || userProfile.banner;
    if (src) openCropModal('banner', src, src, saved);
  });
  document.getElementById('pers-banner-clear')?.addEventListener('click', () => {
    clearCropMeta('banner');
    setProfilePatch({ banner: '', bannerPos: 50 });
    updateAuthUI();
    showToast('Баннер удалён');
  });

  // Видимость блоков и картинок в профиле — переключаем на месте с фиксацией позиции без дёрганья!
  const bindVis = (id, key, secId) => {
    document.getElementById(id)?.addEventListener('change', e => {
      const on = e.target.checked;
      const editor = $authBody.querySelector('.profile-editor');
      const beforeTop = editor ? editor.getBoundingClientRect().top : 0;
      setProfilePatch({ [key]: on });
      const sec = document.getElementById(secId);
      if (sec) sec.hidden = !on;
      if (key === 'showBanner') {
        document.getElementById('profile-fullpage')?.classList.toggle('no-banner', !on);
        if (editor) {
          const delta = editor.getBoundingClientRect().top - beforeTop;
          $authModal.scrollTop += delta;
        }
      }
    });
  };
  bindVis('vis-banner', 'showBanner', 'profile-hero-banner');
  bindVis('vis-stats', 'showStats', 'prof-sec-stats');
  bindVis('vis-genres', 'showGenres', 'prof-sec-genres');
  bindVis('vis-recent', 'showRecent', 'prof-sec-recent');

  // Цветовая тема (обновляем класс активной кнопки на месте — без перерисовки и скачков профиля!)
  $authBody.querySelectorAll('[data-accent]').forEach(btn => {
    btn.addEventListener('click', () => {
      setProfilePatch({ accent: btn.dataset.accent });
      applyAccent(userProfile.accent);
      $authBody.querySelectorAll('[data-accent]').forEach(b => {
        b.classList.toggle('active', b.dataset.accent === userProfile.accent);
      });
      showToast('Цветовая тема обновлена!');
    });
  });

  // Сброс профиля и списков — строго в 3 этапа подтверждения
  document.getElementById('pers-reset-account')?.addEventListener('click', () => {
    openConfirmDialog({
      steps: [
        {
          badge: 'Этап 1 из 3',
          title: 'Сбросить профиль и списки?',
          desc: 'Вы собираетесь очистить профиль и все списки на этом аккаунте. Нажмите «Продолжить», если уверены.',
          okLabel: 'Продолжить (1/3)',
        },
        {
          badge: 'Этап 2 из 3',
          title: 'Все данные аккаунта будут удалены',
          desc: 'Будут удалены ник, аватарка, баннер, все списки, серии, оценки, даты и комментарии этого аккаунта.',
          okLabel: 'Точно продолжить (2/3)',
        },
        {
          badge: 'Этап 3 из 3',
          title: 'Последнее подтверждение',
          desc: 'Отменить сброс после этого шага будет невозможно. Очистить профиль и списки полностью?',
          okLabel: 'Да, сбросить всё',
        },
      ],
      onConfirm: async () => {
        resetLocalAccountData();
        await clearCropMeta('avatar');
        await clearCropMeta('banner');
        persistList(true);
        setProfilePatch({ updatedAt: Date.now() });
        editingProfile = false;
        updateAuthUI();
        renderTabs();
        if (state.view === 'mylist' && !state.search) renderMyList();
        showToast('Профиль и списки этого аккаунта очищены');
      },
    });
  });
  document.getElementById('pers-delete-account')?.addEventListener('click', () => {
    openAccountDeletion(authState.user?.uid, () => {
      closeAuthModal();
      updateNotifBadge();
      showToast('Аккаунт удалён.');
      if (state.view === 'mylist') reloadCatalog();
    });
  });

  document.getElementById('pers-save')?.addEventListener('click', () => {
    const nick = document.getElementById('pers-nick')?.value.trim() || '';
    const bio = document.getElementById('pers-bio')?.value.trim() || '';
    setProfilePatch({ nickname: nick, bio });
    editingProfile = false;
    updateAuthUI();
    showToast('Профиль сохранён!');
  });

  // Быстрый возврат скрытых карточек и жанров в профиле
  document.getElementById('prof-show-cards-now')?.addEventListener('click', () => {
    setProfilePatch({ showRecent: true, showGenres: true });
    renderAuthModal();
    showToast('Карточки тайтлов снова отображаются в профиле');
  });

  // Переключатель Аниме / Манга / Манхва / Маньхуа прямо в профиле
  $authBody.querySelectorAll('[data-profile-media]').forEach(btn => {
    btn.addEventListener('click', () => {
      profileFilter = { media: btn.dataset.profileMedia || 'all', genre: '', status: '', showAll: false };
      renderAuthModal();
    });
  });

  // Компактный выпадающий фильтр по любимым жанрам в профиле
  const $profGenreDrop = document.getElementById('profile-genre-dropdown');
  const $profGenreBtn = document.getElementById('profile-genre-trigger');
  const $profGenreMenu = document.getElementById('profile-genre-menu');
  const setProfGenreOpen = open => {
    if (!$profGenreMenu || !$profGenreBtn) return;
    $profGenreMenu.hidden = !open;
    $profGenreDrop?.classList.toggle('is-open', open);
    $profGenreBtn.setAttribute('aria-expanded', String(open));
  };
  $profGenreBtn?.addEventListener('click', e => {
    e.stopPropagation();
    setProfGenreOpen($profGenreMenu?.hidden ?? false);
  });
  const onProfGenreOutside = e => {
    if (!$profGenreDrop?.isConnected) {
      document.removeEventListener('click', onProfGenreOutside);
      return;
    }
    if ($profGenreMenu && !$profGenreMenu.hidden && !$profGenreDrop.contains(e.target)) {
      setProfGenreOpen(false);
    }
  };
  document.addEventListener('click', onProfGenreOutside);

  $authBody.querySelectorAll('[data-profile-genre]').forEach(btn => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.profileGenre || '';
      setProfGenreOpen(false);
      profileFilter = { ...profileFilter, genre: g, status: '', showAll: false };
      renderAuthModal();
    });
  });
  document.getElementById('profile-genre-reset')?.addEventListener('click', () => {
    profileFilter = { ...profileFilter, genre: '', status: '', showAll: false };
    renderAuthModal();
  });

  // Фильтр по статусу (клик по карточкам статистики в профиле)
  $authBody.querySelectorAll('[data-profile-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.profileStatus;
      if (userProfile.showRecent === false) setProfilePatch({ showRecent: true });
      profileFilter = profileFilter.status === st
        ? { ...profileFilter, genre: '', status: '', showAll: false }
        : { ...profileFilter, genre: '', status: st, showAll: false };
      renderAuthModal();
    });
  });

  // Размер карточек тайтлов в профиле (Мелкие / Средние / Крупные) — переключается на месте!
  $authBody.querySelectorAll('[data-profile-size]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sz = btn.dataset.profileSize || 'medium';
      setProfilePatch({ profileCardSize: sz });
      const grid = document.getElementById('profile-recent-grid');
      if (grid) grid.className = `profile-recent-grid size-${sz}`;
      $authBody.querySelectorAll('[data-profile-size]').forEach(b => {
        const active = b.dataset.profileSize === sz;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  document.getElementById('profile-show-all')?.addEventListener('click', () => {
    profileFilter = { ...profileFilter, showAll: true };
    renderAuthModal();
  });

  document.getElementById('profile-filter-clear')?.addEventListener('click', () => {
    profileFilter = { ...profileFilter, genre: '', status: '', showAll: false };
    renderAuthModal();
  });

  // Переход из жанра в профиле в общий каталог по этому жанру
  $authBody.querySelectorAll('[data-profile-genre-catalog]').forEach(btn => {
    btn.addEventListener('click', () => {
      const gName = btn.dataset.profileGenreCatalog;
      const targetMedia = profileFilter.media && profileFilter.media !== 'all' ? profileFilter.media : 'anime';
      const genreList = isReadMedia(targetMedia) ? MANGA_GENRES : GENRES;
      const found = genreList.find(g => g.ru.toLowerCase() === gName.toLowerCase());
      closeAuthModal();
      if (state.media !== targetMedia) {
        state.media = targetMedia;
        renderMediaUI();
      }
      if (state.view === 'mylist' || state.view === 'schedule') state.view = 'popular';
      state.search = '';
      $q.value = '';
      syncSearchUI();
      if (found) {
        const gId = state.source === 'shiki' ? found.id : found.al;
        customGenre = { source: state.source, media: state.media, id: gId, ru: found.ru };
        state.genre = gId;
      } else {
        // Если редкий жанр — ищем id среди сохранённых записей
        const matchObj = Object.values(userList)
          .flatMap(it => it.genres || [])
          .find(g => g?.ru === gName && g?.id);
        if (matchObj) {
          customGenre = { source: state.source, media: state.media, id: String(matchObj.id), ru: gName };
          state.genre = String(matchObj.id);
        }
      }
      reloadCatalog();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Клик по тайтлам в профиле сразу открывает страницу тайтла (аниме / манги / манхвы)
  $authBody.querySelectorAll('[data-profile-open]').forEach(btn => {
    btn.addEventListener('click', () => {
      const entry = getListEntry(btn.dataset.profileOpen);
      if (!entry) return;
      closeAuthModal(true);
      const openSrc = ['lib', 'manual'].includes(entry.source) || (entry.source === 'kitsu' && !entry.malId && !entry.alId) ? entry.source : state.source;
      const targetId = ['lib', 'manual'].includes(openSrc) ? entry.key : openSrc === 'shiki'
        ? (entry.shikiId || entry.malId || entry.id)
        : openSrc === 'kitsu'
        ? (entry.kitsuId || entry.id)
        : (entry.alId || entry.malId || entry.id);
      const byMalId = Boolean(openSrc === 'anilist' && !entry.alId && (entry.malId || entry.shikiId));
      openModal(openSrc, targetId, true, { byMalId, mediaType: entry.mediaType || 'anime', replaceProfile: true });
    });
  });

  document.getElementById('auth-pass-toggle')?.addEventListener('click', () => {
    const inp = document.getElementById('auth-pass');
    const btn = document.getElementById('auth-pass-toggle');
    if (!inp || !btn) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
    btn.title = show ? 'Скрыть пароль' : 'Показать пароль';
    const openIc = btn.querySelector('.eye-open');
    const offIc = btn.querySelector('.eye-off');
    if (openIc) openIc.hidden = show;
    if (offIc) offIc.hidden = !show;
  });

  document.getElementById('auth-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value;
    const pass = document.getElementById('auth-pass').value;
    const name = document.getElementById('auth-name')?.value || '';
    const subBtn = document.getElementById('auth-submit');
    subBtn.disabled = true;
    try {
      if (authTab === 'register') {
        await registerWithEmail(email, pass, name);
        if (name.trim()) setProfilePatch({ nickname: name.trim() });
        showToast('Аккаунт создан! Списки синхронизируются.');
      } else {
        await loginWithEmail(email, pass);
        showToast('С возвращением! Списки синхронизируются.');
      }
      closeAuthModal();
    } catch (err) {
      showAuthErr(err.message);
      subBtn.disabled = false;
    }
  });

  document.getElementById('auth-google')?.addEventListener('click', async () => {
    try {
      await loginWithGoogle();
      showToast('Вход через Google выполнен!');
      closeAuthModal();
    } catch (err) {
      showAuthErr(err.message);
    }
  });

  document.getElementById('auth-logout')?.addEventListener('click', async () => {
    authTab = 'login';
    editingProfile = false;
    authState = { ...authState, user: null, sync: 'idle' };
    clearSessionHint();
    updateAuthUI();
    await logoutAccount();
    showToast('Вы вышли из аккаунта');
  });

  document.getElementById('auth-sync-now')?.addEventListener('click', async () => {
    await forceSyncNow();
    showToast('Профиль и списки синхронизированы!');
  });
}

function openAuthModal() {
  editingProfile = false;
  profileFilter = { media: 'all', genre: '', status: '' };
  authTab = authState.user ? 'profile' : 'login';
  renderAuthModal();
  if ($authModal.hidden) pushOverlayHistory('profile');
  $authModal.hidden = false;
  $authModal.scrollTop = 0;
  document.body.style.overflow = 'hidden';
}
function closeAuthModal(fromPop = false) {
  if ($authModal.hidden) return;
  editingProfile = false;
  $authModal.hidden = true;
  if ($modal.hidden && (!$adminModal || $adminModal.hidden)) document.body.style.overflow = '';
  if (!fromPop) popOverlayHistory();
}

$accountBtn.addEventListener('click', openAuthModal);
document.getElementById('auth-close').addEventListener('click', () => closeAuthModal());
$authModal.addEventListener('click', e => { if (e.target === $authModal) closeAuthModal(); });

const $drawerAdminBtn = document.getElementById('drawer-admin-btn');
async function syncAdminFlag(user) {
  const ok = user ? await isAdminUser(user) : false;
  if (authState.user?.uid !== user?.uid) return;
  if (authState.isAdmin !== ok) {
    authState = { ...authState, isAdmin: ok };
    if ($drawerAdminBtn) $drawerAdminBtn.hidden = !ok;
    if (!$authModal.hidden) renderAuthModal();
  } else if ($drawerAdminBtn) {
    $drawerAdminBtn.hidden = !ok;
  }
}

onAuthStatusChange(next => {
  if (next.user?.uid !== authState.user?.uid) clearAdminSession();
  authResolved = true;
  authState = { ...next, isAdmin: Boolean(authState.isAdmin && next.user?.uid === authState.user?.uid) };
  saveSessionHint(next);
  updateAuthUI();
  syncAdminFlag(next.user);
});
// Мгновенно показываем профиль при перезагрузке, пока Firebase восстанавливает сессию
const sessionHint = readSessionHint();
if (sessionHint) {
  authState = { configured: true, user: sessionHint, sync: 'syncing', isAdmin: false };
  syncAdminFlag(sessionHint);
}
updateAuthUI();
// Страховка: если сервис входа недоступен (блокировщик, нет сети) — через 6 с показываем «Войти»
setTimeout(() => {
  if (authResolved) return;
  authResolved = true;
  if (!sessionHint) updateAuthUI();
}, 6000);
onCloudListSynced(() => {
  updateAuthUI();
  renderTabs();
  if (state.view === 'mylist' && !state.search) renderMyList();
});

// --- Поделиться своими списками по короткой ссылке (#share=...) ---
const MEDIA_TO_CODE = { anime: 'a', manga: 'm', manhwa: 'w', manhua: 'c', ranobe: 'r' };
const CODE_TO_MEDIA = { a: 'anime', m: 'manga', w: 'manhwa', c: 'manhua', r: 'ranobe' };
const ST_TO_CODE = { watching: 'w', planned: 'p', completed: 'c', on_hold: 'h', dropped: 'd' };
const CODE_TO_ST = { w: 'watching', p: 'planned', c: 'completed', h: 'on_hold', d: 'dropped' };

function bytesToB64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64UrlToBytes(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function encodeSharePayload(obj) {
  const rawBytes = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const buf = await new Response(new Blob([rawBytes]).stream().pipeThrough(cs)).arrayBuffer();
      return 'z.' + bytesToB64Url(new Uint8Array(buf));
    } catch {}
  }
  return 'p.' + bytesToB64Url(rawBytes);
}

async function decodeSharePayload(code) {
  if (typeof code !== 'string' || code.length > 16000) {
    throw new Error('Ссылка слишком длинная.');
  }
  const prefix = code.slice(0, 2);
  const b64 = prefix === 'z.' || prefix === 'p.' ? code.slice(2) : code;
  const bytes = b64UrlToBytes(b64);
  if (bytes.length > 16384) throw new Error('Некорректный размер данных.');
  if (prefix === 'z.' && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const reader = new Blob([bytes]).stream().pipeThrough(ds).getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 65536) {
        await reader.cancel();
        throw new Error('Превышен лимит размера списка.');
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { merged.set(c, offset); offset += c.byteLength; }
    return JSON.parse(new TextDecoder().decode(merged));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

let shareModalState = {
  scope: 'current',
  media: 'anime',
  showScores: true,
  showEps: true,
  showDates: false,
  showNotes: false,
  hideDropped: false,
  showAvatar: true,
  excluded: new Set(),
};

async function getShareAvatar() {
  const avatar = safeImageUrl(userProfile.avatar) || safeImageUrl(authState.user?.photoURL);
  if (/^https:\/\//i.test(avatar)) return avatar.length <= 1000 ? avatar : '';
  if (!avatar.startsWith('data:image/')) return '';
  try {
    const image = new Image();
    image.src = avatar;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    const rect = userProfile.avatarRect;
    const { naturalWidth: width, naturalHeight: height } = image;
    const size = Math.min(width, height);
    const hasCrop = rect && [rect.fx, rect.fy, rect.fw, rect.fh].every(Number.isFinite) && rect.fw > 0 && rect.fh > 0;
    const pos = (value, span) => Math.max(0, Math.min(100, Number.isFinite(Number(value)) ? Number(value) : 50)) * span / 100;
    context.drawImage(image, hasCrop ? rect.fx * width : pos(userProfile.avatarPosX, width - size),
      hasCrop ? rect.fy * height : pos(userProfile.avatarPosY, height - size),
      hasCrop ? rect.fw * width : size, hasCrop ? rect.fh * height : size, 0, 0, 64, 64);
    for (const quality of [0.75, 0.6, 0.4]) {
      const preview = canvas.toDataURL('image/jpeg', quality);
      if (preview.length <= 4600) return preview;
    }
  } catch {}
  return '';
}

async function buildShareLink(scope = 'all', media = state.media) {
  const all = Object.values(userList).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  let items = scope === 'all' ? all : all.filter(it => (it.mediaType || 'anime') === media);
  if (shareModalState.hideDropped) {
    items = items.filter(it => it.listStatus !== 'dropped');
  }
  items = items.filter(it => !shareModalState.excluded.has(it.key));
  if (!items.length) return { url: '', count: 0 };
  const ownerName = userProfile.nickname || authState.user?.displayName || 'Пользователь';
  const packed = items.slice(0, 120).map(it => {
    const row = [
      MEDIA_TO_CODE[it.mediaType || 'anime'] || 'a',
      String(it.shikiId || it.malId || it.id),
      ST_TO_CODE[it.listStatus] || 'p',
      shareModalState.showEps ? (Number(it.watchedEp) || 0) : 0,
      shareModalState.showScores ? (Number(it.userScore) || 0) : 0,
    ];
    const dStr = shareModalState.showDates ? (it.watchedDate || getUserDate(it.key) || '') : '';
    const nStr = shareModalState.showNotes ? (getUserNote(it.key) || '').slice(0, 120) : '';
    const lib = it.source === 'lib' ? parseLibTitleUrl(it.externalUrl) : null;
    const extra = lib ? [lib.externalUrl, it.title] : it.source === 'manual' ? ['', it.title] : null;
    if (dStr || nStr || extra) row.push(dStr);
    if (nStr || extra) row.push(nStr);
    if (extra) row.push(extra);
    return row;
  });
  const payload = { n: ownerName, i: packed };
  if (shareModalState.showAvatar) {
    const rawAv = await getShareAvatar();
    if (rawAv) {
      payload.a = rawAv;
      if (rawAv.startsWith('https://') && userProfile.avatarRect && userProfile.avatarRect.fw > 0 && userProfile.avatarRect.fh > 0) {
        const r = userProfile.avatarRect;
        payload.r = [
          Number(r.fx.toFixed(3)),
          Number(r.fy.toFixed(3)),
          Number(r.fw.toFixed(3)),
          Number(r.fh.toFixed(3)),
        ];
      }
    }
    if (userProfile.bio) payload.b = String(userProfile.bio).slice(0, 120);
  }
  let encoded = await encodeSharePayload(payload);
  if (encoded.length > 16000) {
    let low = 0;
    let high = packed.length;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = await encodeSharePayload({ ...payload, i: packed.slice(0, middle) });
      if (candidate.length <= 16000) { low = middle; encoded = candidate; } else { high = middle; }
    }
    if (!low) return { url: '', count: 0 };
    packed.length = low;
  }
  const baseUrl = `${location.origin}${location.pathname}`;
  return { url: `${baseUrl}#share=${encoded}`, count: packed.length };
}

function renderShareExcludeList() {
  const box = document.getElementById('share-exclude-list');
  if (!box) return;
  const all = Object.values(userList).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const list = shareModalState.scope === 'all'
    ? all
    : all.filter(it => (it.mediaType || 'anime') === shareModalState.media);
  box.innerHTML = list.map(it => {
    const checked = !shareModalState.excluded.has(it.key);
    return `
      <label class="share-ex-item">
        <input type="checkbox" data-share-ex-key="${esc(it.key)}" ${checked ? 'checked' : ''}>
        <span>${esc(it.titleRu || it.title)}</span>
      </label>`;
  }).join('');
}

let shareLinkRevision = 0;
async function refreshShareModalLink() {
  if (!$shareModal) return;
  const revision = ++shareLinkRevision;
  $shareCopyBtn.disabled = true;
  const mediaLabel = MEDIA_SECTIONS[shareModalState.media]?.label || 'Аниме';
  const all = Object.values(userList);
  const curCnt = all.filter(it => (it.mediaType || 'anime') === shareModalState.media).length;
  $shareScopeRow?.querySelectorAll('[data-share-scope]').forEach(btn => {
    const sc = btn.dataset.shareScope;
    btn.setAttribute('aria-selected', String(sc === shareModalState.scope));
    btn.textContent = sc === 'all' ? `Вся коллекция (${all.length})` : `${mediaLabel} (${curCnt})`;
  });
  renderShareExcludeList();
  const { url, count } = await buildShareLink(shareModalState.scope, shareModalState.media);
  if (revision !== shareLinkRevision || $shareModal.hidden) return;
  if (!count) {
    $shareLinkInput.value = 'В выбранном разделе пока нет тайтлов';
    $shareCopyBtn.disabled = true;
  } else {
    $shareLinkInput.value = url;
    $shareCopyBtn.disabled = false;
  }
}

function openShareModal(defaultScope = 'current', media = state.media) {
  if (!Object.keys(userList).length) {
    showToast('Сначала добавьте хотя бы один тайтл в список!');
    return;
  }
  shareModalState.scope = defaultScope === 'all' ? 'all' : 'current';
  shareModalState.media = MEDIA_SECTIONS[media] ? media : state.media;
  if (!(shareModalState.excluded instanceof Set)) shareModalState.excluded = new Set();
  $shareModal.hidden = false;
  document.body.style.overflow = 'hidden';
  refreshShareModalLink();
}
function closeShareModal() {
  if (!$shareModal) return;
  $shareModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

$mylistShareBtn?.addEventListener('click', () => openShareModal('current', state.media));
$shareModalClose?.addEventListener('click', closeShareModal);
$shareModal?.addEventListener('click', e => { if (e.target === $shareModal) closeShareModal(); });
$shareScopeRow?.addEventListener('click', e => {
  const btn = e.target.closest('[data-share-scope]');
  if (!btn) return;
  shareModalState.scope = btn.dataset.shareScope;
  refreshShareModalLink();
});
$shareCopyBtn?.addEventListener('click', async () => {
  const url = $shareLinkInput?.value;
  if (!url || !/^https?:/i.test(url)) return;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Ссылка скопирована! Отправьте её друзьям.');
  } catch {
    $shareLinkInput.select();
    showToast('Выделите и скопируйте ссылку из поля.');
  }
});

// --- Синхронизация / импорт всех разделов с Shikimori разом ---
const SHIKI_NICK_KEY = 'aninovinki_shiki_nick_v1';
let shikiImportController = null;

function openShikiImportModal() {
  if (!$shikiModal) return;
  const saved = localStorage.getItem(SHIKI_NICK_KEY) || '';
  if ($shikiNickInput && !$shikiNickInput.value) $shikiNickInput.value = saved;
  if ($shikiStatus) { $shikiStatus.hidden = true; $shikiStatus.className = 'util-status'; }
  $shikiModal.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => $shikiNickInput?.focus());
}
function closeShikiImportModal() {
  if (shikiImportController) shikiImportController.abort();
  if (!$shikiModal) return;
  $shikiModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

$shikiClose?.addEventListener('click', closeShikiImportModal);
$shikiModal?.addEventListener('click', e => { if (e.target === $shikiModal) closeShikiImportModal(); });

const $libImportDialog = document.getElementById('list-tools-dialog');
const $libImportForm = document.getElementById('lib-import-form');
const $libImportUser = document.getElementById('lib-import-user');
const $libImportRun = document.getElementById('lib-import-run');
const $libImportStatus = document.getElementById('list-tools-status');
let libImportController = null;

function showLibImportStatus(text = '', style = '') {
  $libImportStatus.textContent = text;
  $libImportStatus.className = `util-status ${style}`;
  $libImportStatus.hidden = !text;
}

document.getElementById('mylist-transfer').innerHTML = renderTransferMenu();
const backupFile = document.getElementById('mylist-backup-file');
let restoringBackup = false;

document.addEventListener('click', event => {
  const menu = event.target.closest('.transfer-menu');
  document.querySelectorAll('.transfer-menu[open]').forEach(open => {
    if (open !== menu) open.open = false;
  });
  const action = event.target.closest('[data-transfer]')?.dataset.transfer;
  if (!menu || !action) return;
  menu.open = false;
  menu.querySelector('summary').focus();
  if (action === 'lib') openLibImportModal();
  if (action === 'shiki') openShikiImportModal();
  if (action === 'export') exportListJSON();
  if (action === 'restore' && !restoringBackup) backupFile.click();
});
document.addEventListener('keydown', event => {
  const menu = event.target.closest('.transfer-menu[open]');
  if (menu && event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
backupFile.addEventListener('change', async () => {
  const file = backupFile.files[0];
  if (!file) return;
  restoringBackup = true;
  try {
    const { added, existing } = await importListFile(file);
    renderTabs();
    if (state.view === 'mylist' && !sharedViewState.active) renderMyList();
    if (!$authModal.hidden) renderAuthModal();
    showToast(`Восстановлено: ${added}. Уже в списках: ${existing}.`);
  } catch (error) {
    showToast(error instanceof SyntaxError ? 'Не удалось прочитать JSON. Выберите копию списков АниНовинок.' : error.message);
  } finally {
    backupFile.value = '';
    restoringBackup = false;
  }
});


function openLibImportModal() {
  showLibImportStatus();
  $libImportDialog.showModal();
  $libImportUser.focus();
}

$libImportDialog?.addEventListener('close', () => {
  libImportController?.abort();
  libImportController = null;
  $libImportRun.disabled = false;
});
$libImportDialog?.addEventListener('click', e => {
  if (e.target === $libImportDialog && !$libImportRun.disabled) $libImportDialog.close();
});

$libImportForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const input = $libImportUser.value.trim();
  const sites = new FormData($libImportForm).getAll('lib-site');
  const uid = authState.user?.uid;
  libImportController?.abort();
  const controller = new AbortController();
  libImportController = controller;
  $libImportRun.disabled = true;
  showLibImportStatus('Ищем профиль Lib…');
  try {
    const result = await fetchLibUserLists(input, sites, controller.signal, ({ site, page, count }) => {
      showLibImportStatus(`${site}: страница ${page}. Найдено тайтлов: ${count}.`);
    });
    if (controller.signal.aborted) return;
    if (authState.user?.uid !== uid) throw new Error('Аккаунт сменился. Запустите импорт снова.');
    if (!result.entries.length) {
      showLibImportStatus(`В открытых закладках профиля «${result.nickname}» на выбранных сайтах тайтлов не найдено.`);
      return;
    }
    for (const { card, patch } of result.entries) setListEntry(card, patch, false);
    persistList();
    if (!result.entries.some(({ card }) => card.mediaType === state.media)) {
      state.media = result.entries[0].card.mediaType;
      renderMediaUI();
    }
    state.listTab = 'all';
    reloadCatalog();
    updateAuthUI();
    const warnings = result.errors.length ? ` Некоторые списки не удалось загрузить. ${result.errors.join(' ')}` : '';
    showLibImportStatus(`Профиль «${result.nickname}». Импортировано тайтлов: ${result.entries.length}.${warnings}`, warnings ? 'err' : 'ok');
  } catch (error) {
    if (!controller.signal.aborted) showLibImportStatus(error.message || 'Не удалось импортировать списки Lib.', 'err');
  } finally {
    if (libImportController === controller) {
      libImportController = null;
      $libImportRun.disabled = false;
    }
  }
});

$shikiForm?.addEventListener('submit', async e => {
  e.preventDefault();
  const nick = $shikiNickInput?.value.trim();
  if (!nick) return;
  if (shikiImportController) shikiImportController.abort();
  shikiImportController = new AbortController();
  $shikiRunBtn.disabled = true;
  $shikiStatus.hidden = false;
  $shikiStatus.className = 'util-status';
  $shikiStatus.textContent = 'Подключаемся к Shikimori…';

  try {
    const res = await fetchShikimoriUserList(
      nick,
      { includeAnime: true, includeManga: true },
      shikiImportController.signal,
      msg => { $shikiStatus.textContent = msg; }
    );
    try { localStorage.setItem(SHIKI_NICK_KEY, res.nickname); } catch {}
    if (!res.items.length) {
      $shikiStatus.className = 'util-status warn';
      $shikiStatus.textContent = `У пользователя «${res.nickname}» пока нет открытых записей в списках Shikimori.`;
      return;
    }
    const counts = { anime: 0, manga: 0, manhwa: 0, manhua: 0, ranobe: 0 };
    for (const row of res.items) {
      setListEntry(row.card, {
        listStatus: row.listStatus,
        watchedEp: row.watchedEp,
        userScore: row.userScore,
      });
      const mt = row.card.mediaType || 'anime';
      counts[mt] = (counts[mt] || 0) + 1;
    }
    renderTabs();
    if (state.view === 'mylist' && !state.search) renderMyList();
    if (!$authModal.hidden) renderAuthModal();
    const parts = [
      counts.anime ? `Аниме: ${counts.anime}` : '',
      counts.manga ? `Манга: ${counts.manga}` : '',
      counts.manhwa ? `Манхва: ${counts.manhwa}` : '',
      counts.manhua ? `Маньхуа: ${counts.manhua}` : '',
      counts.ranobe ? `Ранобэ: ${counts.ranobe}` : '',
    ].filter(Boolean).join(', ');
    $shikiStatus.className = 'util-status ok';
    $shikiStatus.textContent = `Готово! Загружено ${res.items.length} тайтлов (${parts}).`;
    showToast(`Импортировано с Shikimori: ${res.items.length} тайтлов`);
  } catch (err) {
    if (err.name === 'AbortError') return;
    $shikiStatus.className = 'util-status err';
    $shikiStatus.textContent = err.message || 'Не удалось загрузить список с Shikimori.';
  } finally {
    $shikiRunBtn.disabled = false;
  }
});

// --- Форма обратной связи («Написать нам» прямо с сайта) ---
let fbTopic = 'Идея';

function openFeedbackModal() {
  if (!$fbModal) return;
  closeSideDrawer();
  if ($fbStatus) { $fbStatus.hidden = true; $fbStatus.className = 'util-status'; }
  $fbModal.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => $fbText?.focus());
}
function closeFeedbackModal() {
  if (!$fbModal) return;
  $fbModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

$drawerFeedbackBtn?.addEventListener('click', openFeedbackModal);
$footerFeedbackBtn?.addEventListener('click', openFeedbackModal);
$fbClose?.addEventListener('click', closeFeedbackModal);
$fbModal?.addEventListener('click', e => { if (e.target === $fbModal) closeFeedbackModal(); });
$fbTopics?.addEventListener('click', e => {
  const btn = e.target.closest('[data-fb-topic]');
  if (!btn) return;
  fbTopic = btn.dataset.fbTopic;
  $fbTopics.querySelectorAll('[data-fb-topic]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
});
$fbText?.addEventListener('input', () => {
  if ($fbCounter) $fbCounter.textContent = `${$fbText.value.length} / 1200`;
});
$fbForm?.addEventListener('submit', async e => {
  e.preventDefault();
  const text = $fbText.value.trim();
  const contact = $fbContact.value.trim();
  if (text.length < 3) return;
  $fbSubmit.disabled = true;
  $fbStatus.hidden = false;
  $fbStatus.className = 'util-status';
  $fbStatus.textContent = 'Отправляем сообщение…';
  try {
    await submitFeedbackMessage({ topic: fbTopic, contact, text });
    $fbText.value = '';
    if ($fbCounter) $fbCounter.textContent = '0 / 1200';
    $fbStatus.className = 'util-status ok';
    $fbStatus.textContent = 'Спасибо! Ваше сообщение отправлено команде сайта.';
    showToast('Сообщение отправлено!');
  } catch (err) {
    $fbStatus.className = 'util-status err';
    if (err.code === 'permission-denied') {
      $fbStatus.innerHTML = `${esc(err.message)} Для публичного сообщения можно открыть <a href="https://github.com/aninovinki/aninovinki.github.io/issues/new" target="_blank" rel="noopener noreferrer">GitHub Issues ↗</a>.`;
    } else {
      $fbStatus.textContent = err.message || 'Не удалось отправить сообщение.';
    }
  } finally {
    $fbSubmit.disabled = false;
  }
});

const sharedViewState = {
  active: false,
  ownerName: '',
  items: [], // hydrated objects + sharedInfo
  mediaFilter: 'all',
  statusFilter: 'all',
};

function renderSharedGrid() {
  if (!sharedViewState.active) return;
  const mediaCounts = { all: sharedViewState.items.length, anime: 0, manga: 0, manhwa: 0, manhua: 0, ranobe: 0 };
  for (const x of sharedViewState.items) {
    const mt = x.card.mediaType || 'anime';
    mediaCounts[mt] = (mediaCounts[mt] || 0) + 1;
  }
  const mTabs = [
    { id: 'all', label: 'Всё' },
    { id: 'anime', label: 'Аниме' },
    { id: 'manga', label: 'Манга' },
    { id: 'manhwa', label: 'Манхва' },
    { id: 'manhua', label: 'Маньхуа' },
    { id: 'ranobe', label: 'Ранобэ' },
  ].filter(t => t.id === 'all' || mediaCounts[t.id] > 0);

  $sharedMediaTabs.innerHTML = mTabs.map(t => `
    <button type="button" class="subtab" data-sh-media="${t.id}" aria-selected="${sharedViewState.mediaFilter === t.id}">
      ${esc(t.label)} <span class="cnt">${mediaCounts[t.id] || 0}</span>
    </button>`).join('');

  const byMedia = sharedViewState.mediaFilter === 'all'
    ? sharedViewState.items
    : sharedViewState.items.filter(x => (x.card.mediaType || 'anime') === sharedViewState.mediaFilter);

  const stCounts = { all: byMedia.length };
  for (const s of LIST_STATUSES) stCounts[s.id] = 0;
  for (const x of byMedia) stCounts[x.info.listStatus] = (stCounts[x.info.listStatus] || 0) + 1;

  const isReadOnly = sharedViewState.mediaFilter !== 'all' && isReadMedia(sharedViewState.mediaFilter);
  const stTabs = [
    { id: 'all', label: 'Все' },
    ...LIST_STATUSES.map(s => ({ id: s.id, label: isReadOnly ? s.readLabel : s.label })),
  ].filter(t => t.id === 'all' || stCounts[t.id] > 0);

  $sharedStatusTabs.innerHTML = stTabs.map(t => `
    <button type="button" class="subtab" data-sh-status="${t.id}" aria-selected="${sharedViewState.statusFilter === t.id}">
      ${esc(t.label)} <span class="cnt">${stCounts[t.id] || 0}</span>
    </button>`).join('');

  const shown = sharedViewState.statusFilter === 'all'
    ? byMedia
    : byMedia.filter(x => x.info.listStatus === sharedViewState.statusFilter);

  if (!shown.length) {
    $grid.innerHTML = '';
    showState('В этом фильтре пусто', 'Попробуйте выбрать другой раздел или статус.');
    return;
  }
  hideState();
  $grid.innerHTML = shown.map(x => cardHTML(x.card, false, 'shiki', x.info)).join('');
  observeMissingLibCovers();
  observeCatalogChapters();
}

async function openSharedView(shareCode) {
  if (listController) listController.abort();
  sharedViewState.active = true;
  sharedViewState.mediaFilter = 'all';
  sharedViewState.statusFilter = 'all';
  sharedViewState.items = [];

  $sharedBanner.hidden = false;
  $mylistBar.hidden = true;
  if ($customListCreator) $customListCreator.hidden = true;
  if ($customListToolbar) $customListToolbar.hidden = true;
  $mylistFilters.hidden = true;
  $filtersControls.style.display = 'none';
  setFiltersOpen(false);
  $schedule.hidden = true;
  $grid.hidden = false;
  $moreWrap.hidden = true;
  hideState();
  $grid.innerHTML = renderSkeletons(8);

  try {
    const parsed = await decodeSharePayload(shareCode);
    const owner = String(parsed?.n || 'Пользователь').slice(0, 40);
    const ownerAv = typeof parsed?.a === 'string' && parsed.a.length <= 4600 ? safeImageUrl(parsed.a) : '';
    const ownerBio = typeof parsed?.b === 'string' ? parsed.b.slice(0, 120) : '';
    const ownerRect = Array.isArray(parsed?.r) && parsed.r.length === 4 ? parsed.r : null;
    const rawItems = (Array.isArray(parsed?.i) ? parsed.i : []).slice(0, 150);
    sharedViewState.ownerName = owner;
    $head.textContent = `Список: ${owner}`;
    $headSub.textContent = 'Чужая коллекция — вы можете открыть любой тайтл и добавить его себе';
    $sharedTitle.textContent = owner;
    const $sharedAvatar = document.getElementById('shared-avatar');
    const $sharedBio = document.getElementById('shared-bio');
    if ($sharedAvatar) {
      const initial = (owner[0] || 'П').toUpperCase();
      if (ownerAv) {
        let st = 'object-fit:cover;width:100%;height:100%';
        if (ownerRect && ownerRect.every(Number.isFinite) && ownerRect[2] > 0 && ownerRect[3] > 0) {
          const [fx, fy, fw, fh] = ownerRect;
          st = `position:absolute;max-width:none;max-height:none;width:${(100 / fw).toFixed(3)}%;height:${(100 / fh).toFixed(3)}%;left:${((-fx / fw) * 100).toFixed(3)}%;top:${((-fy / fh) * 100).toFixed(3)}%;object-fit:fill`;
        }
        $sharedAvatar.innerHTML = `<img src="${esc(ownerAv)}" alt="${esc(owner)}" referrerpolicy="no-referrer" style="${st}">`;
        $sharedAvatar.firstElementChild.addEventListener('error', () => { $sharedAvatar.textContent = initial; }, { once: true });
      } else {
        $sharedAvatar.textContent = initial;
      }
    }
    if ($sharedBio) {
      $sharedBio.textContent = ownerBio;
      $sharedBio.hidden = !ownerBio;
    }
    $sharedSub.textContent = `Всего тайтлов: ${rawItems.length}`;

    const animeIds = [];
    const mangaIds = [];
    const metaList = rawItems.map(row => {
      if (!Array.isArray(row)) return null;
      const mt = Object.hasOwn(CODE_TO_MEDIA, row[0]) ? CODE_TO_MEDIA[row[0]] : 'anime';
      const id = String(row[1] || '');
      const extra = Array.isArray(row[7]) && typeof row[7][1] === 'string' ? row[7] : null;
      const localCard = extra ? (extra[0] ? parseLibTitleUrl(extra[0], extra[1]) : makeManualListCard(extra[1], mt)) : null;
      if (!localCard) {
        if (!/^\d{1,10}$/.test(id)) return null;
        if (isReadMedia(mt)) mangaIds.push(id);
        else animeIds.push(id);
      }
      return {
        mediaType: mt,
        id,
        localCard,
        listStatus: Object.hasOwn(CODE_TO_ST, row[2]) ? CODE_TO_ST[row[2]] : 'planned',
        watchedEp: Math.max(0, Math.min(99999, Number(row[3]) || 0)),
        userScore: Math.max(0, Math.min(10, Number(row[4]) || 0)),
        watchedDate: typeof row[5] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row[5]) ? row[5] : '',
        userNote: typeof row[6] === 'string' ? row[6].slice(0, 140) : '',
      };
    }).filter(Boolean);

    const fetchBatches = async (ids, isRead) => {
      const out = [];
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = await hydrateShikiTitlesByIds(ids.slice(i, i + 50), undefined, isRead);
        out.push(...chunk);
      }
      return out;
    };

    const [animes, mangas] = await Promise.all([
      animeIds.length ? fetchBatches(animeIds, false) : [],
      mangaIds.length ? fetchBatches(mangaIds, true) : [],
    ]);

    const animeMap = new Map(animes.map(a => [String(a.id), a]));
    const mangaMap = new Map(mangas.map(m => [String(m.id), m]));

    sharedViewState.items = metaList.map(m => {
      const card = m.localCard || (isReadMedia(m.mediaType) ? mangaMap.get(m.id) : animeMap.get(m.id));
      if (!card) return null;
      cardIndex.set(card.key, card);
      return { card, info: m };
    }).filter(Boolean);

    $sharedSub.textContent = `Показано тайтлов: ${sharedViewState.items.length}`;
    renderSharedGrid();
  } catch {
    $grid.innerHTML = '';
    showState(
      'Не удалось открыть список',
      'Ссылка повреждена или неполная. Попросите друга скопировать ссылку ещё раз.',
      '<button class="btn-primary" type="button" id="shared-err-exit">Перейти в каталог</button>'
    );
    document.getElementById('shared-err-exit')?.addEventListener('click', () => exitSharedView(true));
  }
}

function exitSharedView(reload = true) {
  sharedViewState.active = false;
  sharedViewState.items = [];
  $sharedBanner.hidden = true;
  if (reload) {
    history.replaceState(null, '', location.pathname + location.search);
    reloadCatalog(false);
  }
}

$sharedExit?.addEventListener('click', () => exitSharedView(true));
$sharedMediaTabs?.addEventListener('click', e => {
  const btn = e.target.closest('[data-sh-media]');
  if (!btn) return;
  sharedViewState.mediaFilter = btn.dataset.shMedia;
  sharedViewState.statusFilter = 'all';
  renderSharedGrid();
});
$sharedStatusTabs?.addEventListener('click', e => {
  const btn = e.target.closest('[data-sh-status]');
  if (!btn) return;
  sharedViewState.statusFilter = btn.dataset.shStatus;
  renderSharedGrid();
});

// --- История выпавших случайных тайтлов ---
function formatRolledTime(ts) {
  try {
    return new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderHistoryModal() {
  const list = getRandomHistory();
  if ($historyClear) $historyClear.hidden = list.length === 0;
  if (!list.length) {
    $historyBody.innerHTML = '<div class="history-empty">Здесь появятся все тайтлы, которые выпадут по кнопке «Случайное».</div>';
    return;
  }
  $historyBody.innerHTML = list.map(it => {
    const secLabel = MEDIA_SECTIONS[it.mediaType]?.label || 'Аниме';
    const metaParts = [secLabel, it.format, it.score ? `★ ${Number(it.score).toFixed(1)}` : '', formatRolledTime(it.rolledAt)].filter(Boolean);
    return `
      <button type="button" class="history-item" data-hist-open="${esc(it.source)}:${esc(it.mediaType || 'anime')}:${esc(it.id)}">
        <img src="${esc(it.poster)}" alt="${esc(it.title)}" loading="lazy" data-image-fallback="hide">
        <span class="history-info">
          <span class="history-title">${esc(it.title)}</span>
          <span class="history-meta">${esc(metaParts.join(' · '))}</span>
        </span>
      </button>`;
  }).join('');
}

function openHistoryModal() {
  renderHistoryModal();
  $historyModal.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeHistoryModal() {
  $historyModal.hidden = true;
  if ($modal.hidden && $authModal.hidden) document.body.style.overflow = '';
}

$randomHistoryBtn?.addEventListener('click', openHistoryModal);
$historyClose?.addEventListener('click', closeHistoryModal);
$historyModal?.addEventListener('click', e => { if (e.target === $historyModal) closeHistoryModal(); });
$historyClear?.addEventListener('click', () => {
  clearRandomHistory();
  renderHistoryModal();
  showToast('История случайных тайтлов очищена');
});
$historyBody?.addEventListener('click', e => {
  const btn = e.target.closest('[data-hist-open]');
  if (!btn) return;
  const [src, mt, id] = btn.dataset.histOpen.split(':');
  closeHistoryModal();
  modalHistory = [];
  openModal(src, id, true, { mediaType: mt || 'anime' });
});

// --- Случайный тайтл (аниме / манга / манхва / маньхуа) с плавной motion-анимацией ---
$randomBtn.addEventListener('click', async () => {
  if ($randomBtn.disabled) return;
  $randomBtn.disabled = true;
  $randomBtn.classList.add('is-rolling');
  const startedAt = performance.now();
  try {
    const item = await fetchRandomAnime({
      media: state.media,
      source: state.source,
      genre: state.genre,
      kind: state.kind,
      season: state.season,
      minScore: state.minScore,
    });
    const elapsed = performance.now() - startedAt;
    if (elapsed < 380) await new Promise(r => setTimeout(r, 380 - elapsed));
    cardIndex.set(item.key, item);
    addRandomHistory(item);
    modalHistory = [];
    $modal.classList.add('is-random-reveal');
    setTimeout(() => $modal.classList.remove('is-random-reveal'), 600);
    openModal(item.source, item.id, true, { mediaType: item.mediaType || state.media });
  } catch (err) {
    showToast(err.message);
  } finally {
    $randomBtn.classList.remove('is-rolling');
    $randomBtn.disabled = false;
  }
});

// --- Быстрый выбор статуса прямо с карточки («+ В список») ---
let quickPopKey = null;

function closeQuickStatusPop() {
  if (!$quickStatusPop) return;
  $quickStatusPop.hidden = true;
  quickPopKey = null;
}

function openQuickStatusPop(btn, key) {
  if (!$quickStatusPop) return;
  if (!$quickStatusPop.hidden && quickPopKey === key) {
    closeQuickStatusPop();
    return;
  }
  const existing = getListEntry(key);
  const item = cardIndex.get(key) || existing;
  if (!item) return;
  quickPopKey = key;
  const curSt = existing?.listStatus || '';
  const curFav = Boolean(existing?.favorite);
  const isRead = isReadMedia(item.mediaType || state.media);

  const customLists = getCustomLists();
  const customPopHtml = customLists.length
    ? `<div class="qpop-sep" aria-hidden="true"></div><div class="qpop-sec-lbl">Мои категории</div>`
      + customLists.map(cl => {
        const active = cl.items.includes(key);
        return `
        <button type="button" class="status-opt status-opt-custom ${active ? 'is-selected' : ''}" role="option" aria-selected="${active}" data-qpop-custom="${esc(cl.id)}">
          <span class="status-dot st-custom" aria-hidden="true"></span>
          <span class="status-opt-label">${esc(cl.name)}</span>
          <span class="status-opt-check" aria-hidden="true">✓</span>
        </button>`;
      }).join('')
    : '';

  $quickStatusPop.innerHTML = `
    <button type="button" class="status-opt status-opt-fav ${curFav ? 'is-selected' : ''}" role="option" aria-selected="${curFav}" data-qpop-fav="1">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="${curFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
      <span class="status-opt-label">Любимое</span>
      <span class="status-opt-check" aria-hidden="true">✓</span>
    </button>
    <div class="qpop-sep" aria-hidden="true"></div>`
    + LIST_STATUSES.map(s => `
    <button type="button" class="status-opt ${curSt === s.id ? 'is-selected' : ''}" role="option" aria-selected="${curSt === s.id}" data-qpop-val="${esc(s.id)}">
      <span class="status-dot st-${esc(s.id)}" aria-hidden="true"></span>
      <span class="status-opt-label">${esc(isRead ? s.readLabel : s.label)}</span>
      <span class="status-opt-check" aria-hidden="true">✓</span>
    </button>`).join('') + customPopHtml + ((curSt || curFav || customLists.some(cl => cl.items.includes(key)))
    ? '<button type="button" class="status-opt status-opt-clear" role="option" aria-selected="false" data-qpop-val=""><span class="status-opt-label">Убрать из списка</span></button>'
    : '');

  $quickStatusPop.hidden = false;
  const rect = btn.getBoundingClientRect();
  const popW = $quickStatusPop.offsetWidth || 204;
  const above = Math.max(0, rect.top - 16);
  const below = Math.max(0, window.innerHeight - rect.bottom - 16);
  const opensUp = $quickStatusPop.scrollHeight > below && above > below;
  $quickStatusPop.style.maxHeight = `${opensUp ? above : below}px`;
  const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
  const top = opensUp ? Math.max(10, rect.top - $quickStatusPop.offsetHeight - 6) : rect.bottom + 6;
  $quickStatusPop.style.left = `${Math.round(left)}px`;
  $quickStatusPop.style.top = `${Math.round(top)}px`;
}

$quickStatusPop?.addEventListener('click', e => {
  const customOpt = e.target.closest('[data-qpop-custom]');
  if (customOpt && quickPopKey) {
    e.stopPropagation();
    const key = quickPopKey;
    const item = cardIndex.get(key) || getListEntry(key);
    const listId = customOpt.dataset.qpopCustom;
    closeQuickStatusPop();
    if (!item || !listId) return;
    const res = toggleTitleInCustomList(listId, item);
    if (res.list) {
      refreshCardStatusUI(key);
      showToast(res.added ? `«${item.title}» добавлено в «${res.list.name}»` : `«${item.title}» убрано из «${res.list.name}»`);
    }
    return;
  }
  const favOpt = e.target.closest('[data-qpop-fav]');
  if (favOpt && quickPopKey) {
    e.stopPropagation();
    const key = quickPopKey;
    const existing = getListEntry(key);
    const item = cardIndex.get(key) || existing;
    closeQuickStatusPop();
    if (!item) return;
    const nextFav = !existing?.favorite;
    setListEntry(item, { favorite: nextFav });
    refreshCardStatusUI(key);
    showToast(nextFav ? `«${item.title}» добавлено в «Любимое»` : `«${item.title}» убрано из «Любимого»`);
    return;
  }
  const opt = e.target.closest('[data-qpop-val]');
  if (!opt || !quickPopKey) return;
  e.stopPropagation();
  const key = quickPopKey;
  const val = opt.dataset.qpopVal;
  const item = cardIndex.get(key) || getListEntry(key);
  closeQuickStatusPop();
  if (!item) return;
  const isRead = isReadMedia(item.mediaType || state.media);
  if (val === '') {
    askConfirmRemove(item.title, () => {
      setListEntry(item, { remove: true });
      refreshCardStatusUI(key);
      showToast(`«${item.title}» убрано из списков`);
    });
    return;
  }
  const existing = getListEntry(key);
  if (existing?.listStatus === val) {
    if (existing.favorite || getTitleCustomLists(key).length > 0) {
      setListEntry(item, { listStatus: '', keepEntry: true });
      refreshCardStatusUI(key);
      showToast(`Убрано из «${getStatusLabel(val, isRead)}»`);
    } else {
      askConfirmRemove(item.title, () => {
        setListEntry(item, { remove: true });
        refreshCardStatusUI(key);
        showToast(`«${item.title}» убрано из списков`);
      });
    }
    return;
  }
  const next = setListEntry(item, { listStatus: val });
  refreshCardStatusUI(key);
  showToast(`«${item.title}» → ${getStatusLabel(next.listStatus, isRead)}`);
});

document.addEventListener('click', e => {
  if (!$quickStatusPop || $quickStatusPop.hidden) return;
  if (e.target.closest('#quick-status-pop') || e.target.closest('[data-quick-list]')) return;
  closeQuickStatusPop();
});
window.addEventListener('scroll', () => {
  if ($quickStatusPop && !$quickStatusPop.hidden) closeQuickStatusPop();
}, { passive: true });

// --- Клики по сетке и расписанию ---
$grid.addEventListener('click', e => {
  const notifyBtn = e.target.closest('[data-card-notify]');
  if (notifyBtn) {
    const key = notifyBtn.dataset.cardNotify;
    const entry = getListEntry(key);
    if (!entry) return;
    const enabled = toggleEntryNotify(key);
    const host = notifyBtn.parentElement;
    if (host) host.innerHTML = notificationButton(entry, entry);
    if ($notifModal && !$notifModal.hidden) renderNotifModal();
    showToast(enabled ? 'Уведомления включены' : 'Уведомления для этого тайтла отключены');
    return;
  }
  const removeCustomBtn = e.target.closest('[data-remove-custom-list]');
  if (removeCustomBtn) {
    const listId = removeCustomBtn.dataset.removeCustomList;
    const key = removeCustomBtn.dataset.removeCustomKey;
    const res = toggleTitleInCustomList(listId, key);
    if (res.list) {
      renderMyList();
      showToast(`Убрано из списка «${res.list.name}»`);
    }
    return;
  }
  const removeBtn = e.target.closest('[data-remove-list]');
  if (removeBtn) {
    const key = removeBtn.dataset.removeList;
    const entry = getListEntry(key);
    if (!entry) return;
    askConfirmRemove(entry.title, () => {
      setListEntry(entry, { listStatus: '' });
      refreshCardStatusUI(key);
      showToast(`«${entry.title}» убрано из списков`);
    });
    return;
  }
  const openEpRevBtn = e.target.closest('[data-open-ep-reviews]');
  if (openEpRevBtn) {
    e.stopPropagation();
    const key = openEpRevBtn.dataset.openEpReviews;
    const item = getListEntry(key) || cardIndex.get(key);
    if (item) openEpReviewsModal(item);
    return;
  }
  const epBtn = e.target.closest('[data-ep-delta]');
  if (epBtn) {
    const key = epBtn.dataset.key;
    const entry = getListEntry(key);
    if (!entry) return;
    const delta = Number(epBtn.dataset.epDelta);
    saveCardProgress(key, (Number(entry.watchedEp) || 0) + delta);
    return;
  }
  const quickBtn = e.target.closest('[data-quick-list]');
  if (quickBtn) {
    e.stopPropagation();
    openQuickStatusPop(quickBtn, quickBtn.dataset.quickList);
    return;
  }
  const cardBtn = e.target.closest('.card-open');
  if (cardBtn) {
    modalHistory = [];
    openModal(cardBtn.dataset.source, cardBtn.dataset.id, true, {
      byMalId: cardBtn.dataset.byMal === '1',
      mediaType: cardBtn.dataset.media || state.media,
    });
  }
});

$schedule.addEventListener('click', e => {
  const btn = e.target.closest('.sched-item');
  if (btn) {
    modalHistory = [];
    openModal(btn.dataset.source, btn.dataset.id);
  }
});

// --- Автоматическое слайдшоу верхнего превью + живого фона из кадров аниме ---
function stopBgSlideshow() {
  clearInterval(bgAutoTimer);
  bgAutoTimer = null;
}

function startBgSlideshow() {
  stopBgSlideshow();
  if (bgFrames.length <= 1) return;
  bgAutoTimer = setInterval(() => {
    if ($modal.hidden || !$lightbox.hidden || !$charModal.hidden) return;
    stepAnimeBackdrop(1, false);
  }, 5000);
}

function applyImageCrossfade($img, url) {
  if (!$img) return;
  if (!url) {
    $img.classList.remove('loaded', 'switching');
    $img.removeAttribute('src');
    return;
  }
  const firstLoad = !$img.getAttribute('src');
  if (firstLoad) {
    $img.classList.remove('loaded', 'switching');
    $img.onload = () => $img.classList.add('loaded');
    $img.src = url;
    if ($img.complete) $img.classList.add('loaded');
    return;
  }
  if ($img.src === url) return;
  $img.classList.add('switching');
  const pre = new Image();
  pre.onload = () => {
    $img.src = url;
    $img.classList.add('loaded');
    requestAnimationFrame(() => $img.classList.remove('switching'));
  };
  pre.onerror = () => $img.classList.remove('switching');
  pre.src = url;
}

function setAnimeBackdrop(url, soft = false) {
  $animeBgImg?.classList.toggle('is-soft-bg', Boolean(soft));
  applyImageCrossfade($animeBgImg, url);
}

function stepAnimeBackdrop(delta, resetTimer = true) {
  if (bgFrames.length <= 1) return;
  bgIdx = (bgIdx + delta + bgFrames.length) % bgFrames.length;
  const f = bgFrames[bgIdx];
  setAnimeBackdrop(typeof f === 'string' ? f : f.url, Boolean(f?.soft));
  $bgDots.querySelectorAll('.bg-dot').forEach((d, i) => d.classList.toggle('active', i === bgIdx));
  if (resetTimer) startBgSlideshow();
}

function setupAnimeBackdrop(detail, preview) {
  stopBgSlideshow();
  const frames = [];
  // Если есть официальный широкоформатный HD-баннер (AniList / Kitsu) — показываем именно его без пиксельных 480p-кадров!
  if (detail?.banner) {
    frames.push({ url: detail.banner, soft: false });
  } else if (detail?.posterLarge || preview?.poster) {
    // Пока грузится HD-баннер (или если его нет у старых тайтлов) — мягкий кинематографичный фон из HD-обложки без пикселей
    frames.push({ url: detail?.posterLarge || preview.poster, soft: true });
  }

  bgFrames = frames;
  bgIdx = 0;
  const first = bgFrames[0];
  setAnimeBackdrop(first ? first.url : '', Boolean(first?.soft));

  $heroPrev.hidden = true;
  $heroNext.hidden = true;
  $bgDots.innerHTML = '';
  $bgDots.hidden = true;
}

$heroPrev.addEventListener('click', () => stepAnimeBackdrop(-1, true));
$heroNext.addEventListener('click', () => stepAnimeBackdrop(1, true));

$bgDots.addEventListener('click', e => {
  const dot = e.target.closest('[data-bg-idx]');
  if (!dot) return;
  bgIdx = Number(dot.dataset.bgIdx) || 0;
  setAnimeBackdrop(bgFrames[bgIdx]);
  $bgDots.querySelectorAll('.bg-dot').forEach((d, i) => d.classList.toggle('active', i === bgIdx));
  startBgSlideshow();
});

function stopSideRotation() {
  clearInterval(sideTimer);
  sideTimer = null;
}

function swapOneSideSlot() {
  if ($modal.hidden || !$charModal.hidden || !$lightbox.hidden || sideHovered) return;
  if (window.innerWidth <= 1280) return;
  const slots = [
    ...$sideLeft.querySelectorAll('.side-slot'),
    ...$sideRight.querySelectorAll('.side-slot'),
  ];
  if (!slots.length || sidePool.length <= slots.length) return;

  // Порядок смены: левый-верх, правый-верх, левый-низ, правый-низ
  const order = [0, 2, 1, 3].filter(i => i < slots.length);
  const slot = slots[order[sideTurn % order.length]];
  sideTurn += 1;
  if (!slot) return;

  const nextChar = sidePool[sideNextIdx % sidePool.length];
  sideNextIdx = (sideNextIdx + 1) % sidePool.length;
  if (!hasRealCharacterPhoto(nextChar)) return;

  // Предзагружаем портрет до начала смены и не показываем сломанные обложки
  const pre = new Image();
  pre.onerror = () => {
    sidePool = sidePool.filter(c => c.key !== nextChar.key && c.image !== nextChar.image);
  };
  pre.onload = () => {
    const oldCard = slot.querySelector('.side-char-card');
    if (oldCard) oldCard.classList.add('leaving');
    setTimeout(() => {
      if ($modal.hidden || !slot.isConnected) return;
      slot.innerHTML = sideCharCardHTML(nextChar, 0);
    }, 440);
  };
  pre.src = nextChar.image;
}

const NO_CHAR_PHOTO_RE = /(?:^|\/)(?:missing(?:_[^/?#]*)?|default(?:_avatar)?|no[-_]?image|no[-_]?photo|placeholder|questionmark[^/?#]*|qm_\d+)\.(?:jpe?g|png|webp|gif|svg)(?:[?#]|$)/i;

function hasRealCharacterPhoto(ch) {
  const img = String(ch?.image || '').trim();
  if (!img || img === PLACEHOLDER_SVG || img.startsWith('data:image/svg')) return false;
  if (!/^https?:\/\//i.test(img)) return false;
  return !NO_CHAR_PHOTO_RE.test(img);
}

function renderSideCharacters(characters = []) {
  stopSideRotation();
  sideHovered = false;
  sideTurn = 0;
  // Берём только персонажей с реальным фото (до 24) для живой смены по бокам
  sidePool = (characters || []).filter(hasRealCharacterPhoto).slice(0, 24);
  if (!sidePool.length) {
    $sideLeft.innerHTML = '';
    $sideRight.innerHTML = '';
    return;
  }

  const initialCount = Math.min(4, sidePool.length);
  const initial = sidePool.slice(0, initialCount);
  sideNextIdx = initialCount % sidePool.length;

  const left = [];
  const right = [];
  initial.forEach((ch, idx) => (idx % 2 === 0 ? left : right).push(ch));

  $sideLeft.innerHTML = left.map((c, i) => `<div class="side-slot">${sideCharCardHTML(c, i)}</div>`).join('');
  $sideRight.innerHTML = right.map((c, i) => `<div class="side-slot">${sideCharCardHTML(c, i)}</div>`).join('');

  if (sidePool.length > initialCount) {
    sideTimer = setInterval(swapOneSideSlot, 4500);
  }
}

$sideLeft.addEventListener('mouseenter', () => { sideHovered = true; });
$sideLeft.addEventListener('mouseleave', () => { sideHovered = false; });
$sideRight.addEventListener('mouseenter', () => { sideHovered = true; });
$sideRight.addEventListener('mouseleave', () => { sideHovered = false; });

// Боковые персонажи стоят ровно и плавно меняются по таймеру, не дёргаясь от курсора мыши

// Клик по боковому персонажу открывает его карточку с описанием
function handleSideCharClick(e) {
  const btn = e.target.closest('[data-open-char]');
  if (!btn) return;
  const [src, id] = btn.dataset.openChar.split(':');
  openCharacterModal(src, id, {
    name: btn.dataset.charName,
    role: btn.dataset.charRole,
    image: btn.dataset.charImg,
  });
}
$sideLeft.addEventListener('click', handleSideCharClick);
$sideRight.addEventListener('click', handleSideCharClick);

// --- Модальное окно и переходы по связанным тайтлам ---
function updateModalBackBtn() {
  $modalBack.hidden = modalHistory.length === 0;
}

async function openModal(source, id, updateUrl = true, opts = {}) {
  const isLocal = source === 'lib' || source === 'manual';
  const localCard = isLocal ? getListEntry(id) || cardIndex.get(id) || opts.localCard : null;
  if (isLocal && !localCard) return;
  if (modalController) modalController.abort();
  modalController = new AbortController();
  const signal = modalController.signal;

  const wasHidden = $modal.hidden;
  if (wasHidden) {
    lastFocus = document.activeElement;
    if (updateUrl && !opts.replaceProfile) pushOverlayHistory('title');
  }
  const mediaType = localCard?.mediaType || opts.mediaType || 'anime';
  const isRead = isReadMedia(mediaType);
  const isMalKey = source === 'shiki' || opts.byMalId;
  const previewKey = isRead
    ? (isMalKey ? `manga:${id}` : source === 'kitsu' ? `kitsu-manga:${id}` : `al-manga:${id}`)
    : (isMalKey ? `mal:${id}` : `${source}:${id}`);
  const preview = localCard || cardIndex.get(previewKey) || getListEntry(previewKey) || null;
  activeDetail = null;

  updateModalBackBtn();
  $sideLeft.innerHTML = '';
  $sideRight.innerHTML = '';
  setupAnimeBackdrop(null, preview);
  $mBody.innerHTML = renderModalSkeleton(preview);
  $modal.hidden = false;
  $modal.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  if (updateUrl && !isLocal && !opts.byMalId && !sharedViewState.active) syncHash(isRead ? `${source}:${mediaType}:${id}` : `${source}:${id}`);

  if (localCard) {
    const link = source === 'lib' ? parseLibTitleUrl(localCard.externalUrl) : null;
    let catalog = null;
    let available = null;
    if (link) {
      try {
        [catalog, available] = await Promise.all([
          resolveLibCatalogDetail(localCard, signal).catch(error => {
            if (signal.aborted) throw error;
            return null;
          }),
          isReadMedia(localCard.mediaType) || isSaekanoPilot(localCard) ? readTitleProgress(localCard) : null,
        ]);
      }
      catch (err) { if (signal.aborted || err?.name === 'AbortError') return; }
    }
    if (signal.aborted || $modal.hidden) return;
    if (catalog) {
      const trackerItem = {
        ...catalog, ...localCard, source: 'lib', genres: catalog.genres, format: catalog.format,
        poster: catalog.poster || localCard.poster, posterLarge: catalog.posterLarge || localCard.posterLarge,
        shikiId: catalog.shikiId || localCard.shikiId, malId: catalog.malId || localCard.malId,
        alId: catalog.alId || localCard.alId, episodes: catalog.episodes || available?.episodes || localCard.episodes,
        episodesAired: catalog.episodesAired ?? available?.episodesAired ?? localCard.episodesAired, status: catalog.status || localCard.status,
        statusRu: catalog.statusRu || localCard.statusRu, nextEpisodeAt: catalog.nextEpisodeAt || localCard.nextEpisodeAt,
      };
      const existing = getListEntry(localCard.key);
      if (existing && (!existing.shikiId && trackerItem.shikiId || !existing.alId && trackerItem.alId
        || trackerItem.poster !== existing.poster || trackerItem.episodes !== existing.episodes
        || trackerItem.episodesAired !== existing.episodesAired
        || trackerItem.genres?.length > (existing.genres?.length || 0))) {
        setListEntry(trackerItem, { genres: trackerItem.genres, format: trackerItem.format });
      }
      activeDetail = { ...catalog, key: localCard.key, episodes: trackerItem.episodes, episodesAired: trackerItem.episodesAired, libLink: link.externalUrl, libLabel: link.externalLabel };
      setupAnimeBackdrop(activeDetail, preview);
      renderSideCharacters(activeDetail.characters);
      $mBody.innerHTML = renderModalFull(activeDetail);
      wireModalTracker(activeDetail, trackerItem);
      return;
    }
    activeDetail = {
      ...localCard, ...available, altTitles: [],
      studios: [], genres: [], characters: [], videos: [],
      externalUrl: link?.externalUrl, externalLabel: link ? `Открыть в ${link.externalLabel}` : '',
      descriptionHtml: link ? `Источник: ${esc(link.externalLabel)}.` : 'Личная запись в списке.',
    };
    saveTitleProgress(getListEntry(localCard.key), available);
    $mBody.innerHTML = renderModalFull(activeDetail);
    wireModalTracker(activeDetail);
    if (link && !localCard.poster) loadMissingLibCover(localCard, $mBody.querySelector('.sheet-poster'));
    return;
  }

  try {
    const preMalId = preview?.malId || ((source === 'shiki' || opts.byMalId) ? id : null);
    const earlyBannerPromise = (!preview?.banner && preMalId)
      ? fetchHdBannerByMalId(preMalId, isRead, modalController.signal).catch(() => '')
      : null;

    let detail = await fetchAnimeDetail(source, id, signal, { ...opts, mediaType });
    signal.throwIfAborted();
    if (isReadMedia(detail.mediaType) && progressLimit(detail) === null) {
      const fields = await readTitleProgress(detail);
      signal.throwIfAborted();
      const saved = getListEntry(detail.key);
      detail = { ...detail, episodesAired: saved?.episodesAired, ...fields };
    }
    activeDetail = detail;
    cardIndex.set(detail.key, detail);
    const detMt = detail.mediaType || mediaType;
    const detIsRead = isReadMedia(detMt);
    if (updateUrl && !sharedViewState.active) syncHash(detIsRead ? `${detail.source}:${detMt}:${detail.id}` : `${detail.source}:${detail.id}`);
    // Если запись есть в списке и не хватает RU/EN названия или ID — тихо дозаполняем
    const existing = getListEntry(detail.key);
    if (existing && (
      (!existing.titleRu && detail.titleRu) ||
      (!existing.titleEn && detail.titleEn) ||
      (!existing.alId && detail.alId) ||
      (!existing.shikiId && detail.shikiId) ||
      (detail.episodes && detail.episodes !== existing.episodes) ||
      (detail.episodesAired && detail.episodesAired !== existing.episodesAired)
    )) {
      setListEntry(detail, {});
    }
    setupAnimeBackdrop(detail, preview);
    renderSideCharacters(detail.characters);
    $mBody.innerHTML = renderModalFull(detail);
    wireModalTracker(detail);

    // Дозаполняем полный список жанров и поджанров в записи списка — для точной статистики в профиле
    {
      const ent = getListEntry(detail.key);
      if (ent && Array.isArray(detail.genres) && detail.genres.length > (ent.genres?.length || 0)) {
        ent.genres = detail.genres.map(g => ({ id: g.id, ru: g.ru }));
        persistList(true);
      }
    }
    // Если у тайтла нет широкоформатного HD-баннера (Shikimori) — применяем заранее запущенный запрос или подтягиваем с AniList!
    if (!detail.banner && detail.malId) {
      const bannerTask = (earlyBannerPromise && String(preMalId) === String(detail.malId) && isRead === detIsRead)
        ? earlyBannerPromise
        : fetchHdBannerByMalId(detail.malId, detIsRead, modalController.signal);
      bannerTask.then(hdBanner => {
        if (!hdBanner || activeDetail !== detail || $modal.hidden) return;
        detail.banner = hdBanner;
        setupAnimeBackdrop(detail, preview);
      }).catch(() => {});
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    $mBody.innerHTML = `
      <div class="state-box" style="padding:56px 24px">
        <h3>Не удалось загрузить подробности</h3>
        <p>${esc(err.message)}</p>
        <button class="btn-primary" type="button" id="retry-modal">Повторить</button>
      </div>`;
    document.getElementById('retry-modal')?.addEventListener('click', () => openModal(source, id, updateUrl, opts));
  }
}

function wireModalTracker(detail, trackerItem = detail) {
  const $dropdown = document.getElementById('m-list-dropdown');
  const $statusBtn = document.getElementById('m-list-status');
  const $statusLabel = document.getElementById('m-list-status-label');
  const $statusMenu = document.getElementById('m-list-menu');
  const $favBtn = document.getElementById('m-fav-btn');
  const $epWrap = document.getElementById('m-ep-wrap');
  const $epListBtn = document.getElementById('m-ep-list-btn');
  const $epRevPanel = document.getElementById('m-ep-reviews-panel');
  const $epInput = document.getElementById('m-ep-input');
  const $epDec = document.getElementById('m-ep-dec');
  const $epInc = document.getElementById('m-ep-inc');
  const $epLimit = document.getElementById('m-ep-limit');
  const $scoreSel = document.getElementById('m-user-score');
  const $scoreWrap = document.getElementById('m-user-score-wrap');
  const $hint = document.getElementById('m-tracker-hint');
  const $dateWrap = document.getElementById('m-date-wrap');
  const $watchDate = document.getElementById('m-watch-date');
  const $dateToday = document.getElementById('m-date-today');
  const $dateClear = document.getElementById('m-date-clear');
  const $epNotifyBtn = document.getElementById('m-ep-notify');
  const $userNote = document.getElementById('m-user-note');
  if (!$statusBtn || !$statusMenu) return;

  const isAnnounced = detail.status === 'anons' || detail.status === 'NOT_YET_RELEASED';
  const isRead = isReadMedia(detail.mediaType);

  const setMenuOpen = open => {
    $statusMenu.hidden = !open;
    $dropdown?.classList.toggle('is-open', open);
    $statusBtn.setAttribute('aria-expanded', String(open));
  };

  const syncTrackerUI = (entry, inPlaceOnly = false) => {
    const inList = Boolean(entry);
    const st = entry?.listStatus || '';
    const showEp = Boolean(inList && !isAnnounced);
    $epWrap.hidden = !showEp;
    if (!showEp && $epRevPanel) {
      $epRevPanel.hidden = true;
      $epListBtn?.setAttribute('aria-expanded', 'false');
      $epListBtn?.classList.remove('is-open');
    }
    if (!inList && $epRevModal && !$epRevModal.hidden && epRevModalItem?.key === detail.key) {
      closeEpReviewsModal();
    }
    if ($scoreWrap) $scoreWrap.hidden = !inList;
    else $scoreSel.hidden = !inList;
    if ($hint) $hint.hidden = !showEp;
    if ($dateWrap) $dateWrap.hidden = false;
    const savedD = entry?.watchedDate || getUserDate(detail.key);
    if ($watchDate) $watchDate.value = savedD;
    if ($dateClear) $dateClear.hidden = !savedD;
    if ($epNotifyBtn) {
      const on = entry?.notifyEp !== false;
      $epNotifyBtn.hidden = !inList;
      $epNotifyBtn.classList.toggle('is-on', on);
      $epNotifyBtn.classList.toggle('is-muted', !on);
      $epNotifyBtn.setAttribute('aria-pressed', String(on));
      const lbl = $epNotifyBtn.querySelector('.ep-notify-lbl');
      const labelText = episodeNotificationLabel(on, entry || detail, false);
      if (lbl) lbl.textContent = labelText;
      else $epNotifyBtn.textContent = labelText;
    }

    $statusBtn.className = `status-trigger ${st ? `st-${st}` : ''}`;
    const dot = $statusBtn.querySelector('.status-dot');
    if (dot) dot.className = `status-dot ${st ? `st-${st}` : ''}`;
    if ($statusLabel) $statusLabel.textContent = st ? getStatusLabel(st, isRead, false) : (inList ? '+ Выбрать статус' : '+ Добавить в список');
    if ($favBtn) {
      const isFav = Boolean(entry?.favorite);
      $favBtn.classList.toggle('is-fav', isFav);
      $favBtn.setAttribute('aria-pressed', String(isFav));
      $favBtn.title = 'Любимое';
      const svg = $favBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
      const sp = $favBtn.querySelector('span');
      if (sp) sp.textContent = 'Любимое';
    }
    $statusMenu.querySelectorAll('[data-status-val]').forEach(opt => {
      const val = opt.dataset.statusVal;
      if (val === '') {
        opt.hidden = !inList;
      } else {
        const selected = val === st;
        opt.classList.toggle('is-selected', selected);
        opt.setAttribute('aria-selected', String(selected));
      }
    });

    if (entry) {
      $epInput.value = entry.watchedEp || 0;
      const limit = progressLimit(entry);
      $epInc.disabled = limit === null || entry.watchedEp >= limit;
      $epDec.disabled = !entry.watchedEp;
      $epLimit.textContent = limit === null ? '' : `/ ${limit}`;
      if ($hint && limit === null) $hint.textContent = isRead
        ? 'Количество глав пока неизвестно. Сохранённый прогресс можно уменьшить.'
        : 'Количество серий пока неизвестно. Сохранённый прогресс можно уменьшить.';
      $scoreSel.value = String(entry.userScore || 0);
      if ($watchDate) $watchDate.value = entry.watchedDate || getUserDate(detail.key);
      if ($dateClear) $dateClear.hidden = !(entry.watchedDate || getUserDate(detail.key));
    } else {
      $epInput.value = 0;
      $scoreSel.value = '0';
      const keptDate = getUserDate(detail.key);
      if ($watchDate) $watchDate.value = keptDate;
      if ($dateClear) $dateClear.hidden = !keptDate;
    }
    if ($userNote && document.activeElement !== $userNote) {
      $userNote.value = getUserNote(detail.key);
    }
    const customIds = new Set(getCustomLists().filter(cl => cl.items.includes(detail.key)).map(cl => cl.id));
    $statusMenu.querySelectorAll('[data-m-custom-list]').forEach(opt => {
      const active = customIds.has(opt.dataset.mCustomList);
      opt.classList.toggle('is-selected', active);
      opt.setAttribute('aria-selected', String(active));
    });
    refreshCardStatusUI(detail.key, { inPlaceOnly });
  };

  $watchDate?.addEventListener('change', () => {
    const val = $watchDate.value || '';
    setUserDate(detail.key, val);
    syncTrackerUI(getListEntry(detail.key), true);
    showToast(val ? 'Дата сохранена' : 'Дата очищена');
  });
  $dateToday?.addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    setUserDate(detail.key, today);
    syncTrackerUI(getListEntry(detail.key), true);
    showToast('Поставлена сегодняшняя дата');
  });
  $dateClear?.addEventListener('click', () => {
    setUserDate(detail.key, '');
    syncTrackerUI(getListEntry(detail.key), true);
    showToast('Дата очищена');
  });

  $epNotifyBtn?.addEventListener('click', () => {
    const cur = getListEntry(detail.key);
    if (!cur) return;
    const on = toggleEntryNotify(detail.key);
    syncTrackerUI(getListEntry(detail.key), true);
    showToast(on ? 'Уведомления включены' : 'Уведомления для этого тайтла отключены');
  });
  const inlineEpState = {
    filter: 'all',
    page: Math.floor(Math.max(0, (Number(getListEntry(detail.key)?.watchedEp) || 1) - 1) / 25),
    jumpEp: 0,
  };
  let inlineEpMounted = false;
  const toggleInlineEpReviews = (forceOpen = false, scrollToPanel = false) => {
    if (!$epRevPanel) return;
    const willOpen = forceOpen ? true : $epRevPanel.hidden;
    if (willOpen) {
      if (!inlineEpMounted) {
        mountEpisodeReviewsPanel($epRevPanel, detail, inlineEpState, () => {
          updateCardEpReviewBadge(detail.key);
        });
        inlineEpMounted = true;
      }
      $epRevPanel.hidden = false;
      $epListBtn?.setAttribute('aria-expanded', 'true');
      $epListBtn?.classList.add('is-open');
      if (scrollToPanel) {
        requestAnimationFrame(() => $epRevPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
      }
    } else {
      $epRevPanel.hidden = true;
      $epListBtn?.setAttribute('aria-expanded', 'false');
      $epListBtn?.classList.remove('is-open');
    }
  };
  $epListBtn?.addEventListener('click', e => {
    e.stopPropagation();
    toggleInlineEpReviews(false, false);
  });
  $mBody.querySelectorAll('[data-toggle-ep-reviews]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!getListEntry(detail.key)) {
        showToast(isRead ? 'Сначала добавьте тайтл в список, чтобы оценивать главы' : 'Сначала добавьте тайтл в список, чтобы оценивать серии');
        return;
      }
      toggleInlineEpReviews($epRevPanel?.hidden ? true : false, $epRevPanel?.hidden);
    });
  });
  let noteSaveTimer = null;
  const saveNoteNow = () => {
    if (!$userNote) return;
    const clean = $userNote.value.slice(0, 1000);
    if (clean === getUserNote(detail.key)) return;
    setUserNote(detail.key, clean);
  };
  $userNote?.addEventListener('input', () => {
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(saveNoteNow, 500);
  });
  $userNote?.addEventListener('blur', () => {
    clearTimeout(noteSaveTimer);
    saveNoteNow();
  });

  $statusBtn.addEventListener('click', e => {
    e.stopPropagation();
    setMenuOpen($statusMenu.hidden);
  });

  $statusMenu.addEventListener('click', e => {
    const customOpt = e.target.closest('[data-m-custom-list]');
    if (customOpt) {
      e.stopPropagation();
      const listId = customOpt.dataset.mCustomList;
      const res = toggleTitleInCustomList(listId, trackerItem);
      if (res.list) {
        syncTrackerUI(getListEntry(detail.key), false);
        showToast(res.added ? `Добавлено в «${res.list.name}»` : `Убрано из «${res.list.name}»`);
      }
      return;
    }
    const opt = e.target.closest('[data-status-val]');
    if (!opt) return;
    e.stopPropagation();
    const val = opt.dataset.statusVal;
    setMenuOpen(false);
    if (val === '') {
      askConfirmRemove(detail.title, () => {
        setListEntry(trackerItem, { remove: true });
        syncTrackerUI(null, false);
        showToast('Убрано из списков');
      });
      return;
    }
    const cur = getListEntry(detail.key);
    if (cur?.listStatus === val) {
      if (cur.favorite || getTitleCustomLists(detail.key).length > 0) {
        const next = setListEntry(trackerItem, { listStatus: '', keepEntry: true });
        syncTrackerUI(next, false);
        showToast(`Убрано из «${getStatusLabel(val, isRead)}»`);
      } else {
        askConfirmRemove(detail.title, () => {
          setListEntry(trackerItem, { remove: true });
          syncTrackerUI(null, false);
          showToast('Убрано из списков');
        });
      }
      return;
    }
    const next = setListEntry(trackerItem, { listStatus: val });
    syncTrackerUI(next, false);
    showToast(`Статус: ${getStatusLabel(next.listStatus, isRead)}`);
  });

  const onOutsideClick = e => {
    if (!$dropdown?.isConnected) {
      document.removeEventListener('click', onOutsideClick);
      return;
    }
    if (!$statusMenu.hidden && !$dropdown.contains(e.target)) {
      setMenuOpen(false);
    }
  };
  document.addEventListener('click', onOutsideClick);

  $favBtn?.addEventListener('click', () => {
    const cur = getListEntry(detail.key);
    const nextFav = !cur?.favorite;
    const next = setListEntry(trackerItem, { favorite: nextFav });
    syncTrackerUI(next, false);
    showToast(nextFav ? 'Добавлено в «Любимое»' : 'Убрано из «Любимого»');
  });

  $epDec.addEventListener('click', () => {
    const cur = getListEntry(detail.key)?.watchedEp || 0;
    const next = setListProgress(trackerItem, cur - 1);
    syncTrackerUI(next, true);
  });

  $epInc.addEventListener('click', () => {
    const cur = getListEntry(detail.key)?.watchedEp || 0;
    const next = setListProgress(trackerItem, cur + 1);
    syncTrackerUI(next, true);
  });

  $epInput.addEventListener('change', () => {
    const next = setListProgress(trackerItem, readProgressInput($epInput));
    syncTrackerUI(next, true);
  });

  $scoreSel.addEventListener('change', () => {
    const next = setListEntry(trackerItem, { userScore: Number($scoreSel.value) || 0 });
    syncTrackerUI(next, true);
  });
}

function closeModal(updateUrl = true, fromPop = false) {
  if ($modal.hidden) return;
  stopBgSlideshow();
  stopSideRotation();
  closeCharacterModal();
  closeLightbox();
  if (modalController) modalController.abort();
  $modal.hidden = true;
  $mBody.innerHTML = '';
  $sideLeft.innerHTML = '';
  $sideRight.innerHTML = '';
  setAnimeBackdrop('');
  activeDetail = null;
  modalHistory = [];
  document.body.style.overflow = '';
  if (updateUrl) syncHash(null);
  if (!fromPop) popOverlayHistory();
  lastFocus?.focus();
}

// --- Карточка персонажа ---
let activeCharacterObj = null;
async function openCharacterModal(source, id, preview) {
  if (charController) charController.abort();
  charController = new AbortController();

  $cBody.innerHTML = renderCharacterSkeleton(preview);
  $charModal.hidden = false;
  document.getElementById('char-close').focus();

  try {
    const ch = await fetchCharacterDetail(source, id, charController.signal);
    const mediaType = preview?.fromTitle?.mediaType || preview?.mediaType || activeDetail?.mediaType || state.media;
    const savedChar = getTierList().savedChars[tierCharacterKey({ source, id, mediaType })];
    const fromTitle = preview?.fromTitle || (activeDetail ? {
      key: activeDetail.key,
      source: activeDetail.source,
      id: String(activeDetail.id),
      mediaType: activeDetail.mediaType || 'anime',
      title: activeDetail.title,
    } : savedChar?.fromTitle || null);
    activeCharacterObj = { ...ch, mediaType, fromTitle };
    $cBody.innerHTML = renderCharacterFull(activeCharacterObj, preview?.role || '', fromTitle);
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

async function copyTextWithToast(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  try {
    await navigator.clipboard.writeText(clean);
    showToast(`Скопировано: «${clean.length > 42 ? `${clean.slice(0, 41)}…` : clean}»`);
  } catch {
    showToast('Выделите текст, чтобы скопировать.');
  }
}

document.getElementById('char-close').addEventListener('click', closeCharacterModal);
$charModal.addEventListener('click', e => { if (e.target === $charModal) closeCharacterModal(); });
$cBody.addEventListener('click', e => {
  const posterBtn = e.target.closest('[data-open-poster]');
  if (posterBtn?.dataset.openPoster) {
    openLightbox([{ originalUrl: posterBtn.dataset.openPoster, label: 'Портрет в полном размере' }], 0);
    return;
  }
  const titleCopyTrigger = e.target.closest('[data-open-title-copy]');
  if (titleCopyTrigger && activeDetail && !window.getSelection?.()?.toString().trim()) {
    openTitleCopyModal(activeDetail);
    return;
  }
  const copyEl = e.target.closest('[data-copy-text]');
  if (copyEl && !window.getSelection?.()?.toString().trim()) {
    copyTextWithToast(copyEl.dataset.copyText);
    return;
  }
  const fromTitleBtn = e.target.closest('[data-open-from-title]');
  if (fromTitleBtn) {
    const src = fromTitleBtn.dataset.ftSource || 'shiki';
    const id = fromTitleBtn.dataset.ftId;
    const mt = fromTitleBtn.dataset.ftMedia || 'anime';
    if (id) {
      closeCharacterModal();
      openModal(src, id, true, { mediaType: mt });
    }
    return;
  }
  const tierBtn = e.target.closest('[data-toggle-char-tier]');
  if (tierBtn && activeCharacterObj) {
    const res = toggleCharForTier(activeCharacterObj);
    tierBtn.classList.toggle('is-in-tier', res.saved);
    tierBtn.textContent = res.saved ? 'В тир-листе ✓' : '+ В тир-лист';
    if (state.view === 'mylist' && state.listTab === 'tierlist') renderTierListView();
    renderListSubtabs();
    showToast(res.saved ? 'Персонаж добавлен в тир-лист!' : 'Персонаж убран из тир-листа');
    return;
  }
  const avBtn = e.target.closest('[data-set-char-avatar]');
  if (!avBtn) return;
  const avUrl = avBtn.dataset.setCharAvatar;
  clearCropMeta('avatar');
  setProfilePatch({ avatar: avUrl, avatarPosX: 50, avatarPosY: 50, avatarZoom: 1, avatarRect: null });
  updateAuthUI();
  openCropModal('avatar', avUrl, avUrl, null);
});

// --- Галерея кадров с перелистыванием ---
function showLightboxSlide(idx) {
  if (!lbShots.length) return;
  lbIndex = (idx + lbShots.length) % lbShots.length;
  const shot = lbShots[lbIndex];
  $lbImg.src = shot.originalUrl || shot.x332Url;
  if (lbShots.length > 1) {
    $lbCounter.hidden = false;
    $lbCounter.textContent = `${lbIndex + 1} / ${lbShots.length}`;
  } else {
    $lbCounter.hidden = true;
    $lbCounter.textContent = '';
  }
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
  if (prev) openModal(prev.source, prev.id, true, { mediaType: prev.mediaType || 'anime' });
});

$modalShare.addEventListener('click', async () => {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Ссылка скопирована!');
  } catch {
    showToast('Скопируйте ссылку из адресной строки браузера.');
  }
});

$mBody.addEventListener('click', e => {
  const posterBtn = e.target.closest('[data-open-poster]');
  if (posterBtn?.dataset.openPoster) {
    openLightbox([{ originalUrl: posterBtn.dataset.openPoster, label: 'Обложка в полном размере' }], 0);
    return;
  }
  const titleCopyTrigger = e.target.closest('[data-open-title-copy]');
  if (titleCopyTrigger && activeDetail && !window.getSelection?.()?.toString().trim()) {
    openTitleCopyModal(activeDetail);
    return;
  }
  const copyEl = e.target.closest('[data-copy-text]');
  if (copyEl && !window.getSelection?.()?.toString().trim()) {
    copyTextWithToast(copyEl.dataset.copyText);
    return;
  }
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
    const relMedia = relBtn.dataset.relMedia || 'anime';
    if (activeDetail) modalHistory.push({ source: activeDetail.source, id: activeDetail.id, mediaType: activeDetail.mediaType || 'anime' });
    openModal(src, id, true, { mediaType: relMedia });
    return;
  }
  const genreBtn = e.target.closest('[data-pick-genre]');
  if (genreBtn) {
    const src = genreBtn.dataset.pickSource;
    const gId = genreBtn.dataset.pickGenre;
    const gMedia = genreBtn.dataset.pickMedia || state.media;
    closeModal(false);
    if (state.media !== gMedia) {
      state.media = MEDIA_SECTIONS[gMedia] ? gMedia : 'anime';
      renderMediaUI();
    }
    if (state.source !== src) {
      state.source = src;
      saveSource(src);
      renderSourceUI();
    }
    if (state.view === 'mylist' || state.view === 'schedule') state.view = 'popular';
    state.search = '';
    $q.value = '';
    syncSearchUI();
    customGenre = { source: src, media: state.media, id: gId, ru: genreBtn.textContent.trim() };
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

$mBody.addEventListener('input', event => {
  if (event.target.id !== 'title-character-filter' || !activeDetail) return;
  const query = event.target.value.trim().toLocaleLowerCase();
  const all = activeDetail.characters;
  const matches = query ? all.filter(ch => ch.name.toLocaleLowerCase().includes(query)) : all;
  document.getElementById('chars-grid').innerHTML = matches.map(charCardHTML).join('') || '<li>Персонаж не найден</li>';
  document.getElementById('show-all-chars')?.remove();
});

document.getElementById('close').addEventListener('click', () => closeModal(true));
$modal.addEventListener('click', e => { if (e.target === $modal) closeModal(true); });

document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (!$lightbox.hidden) {
    if (e.key === 'Escape') return closeLightbox();
    if (e.key === 'ArrowLeft') return showLightboxSlide(lbIndex - 1);
    if (e.key === 'ArrowRight') return showLightboxSlide(lbIndex + 1);
    return;
  }
  if (e.key === 'Enter' && $confirmModal && !$confirmModal.hidden) {
    const activeId = document.activeElement?.id;
    if (activeId !== 'confirm-cancel' && activeId !== 'confirm-close') {
      e.preventDefault();
      $confirmOk?.click();
      return;
    }
  }
  if (e.key === 'Escape') {
    if ($quickStatusPop && !$quickStatusPop.hidden) return closeQuickStatusPop();
    if ($confirmModal && !$confirmModal.hidden) return closeConfirmDialog();
    if ($epRevModal && !$epRevModal.hidden) return closeEpReviewsModal();
    if ($wheelModal && !$wheelModal.hidden) return closeWheelModal();
    if ($notifModal && !$notifModal.hidden) return closeNotifModal();
    if ($onboardModal && !$onboardModal.hidden) return closeOnboardModal();
    if ($tcopyModal && !$tcopyModal.hidden) return closeTitleCopyModal();
    if ($adminModal && !$adminModal.hidden) return closeAdminModal();
    if (!$cropModal.hidden) return closeCropModal();
    if ($shikiModal && !$shikiModal.hidden) return closeShikiImportModal();
    if ($shareModal && !$shareModal.hidden) return closeShareModal();
    if ($fbModal && !$fbModal.hidden) return closeFeedbackModal();
    if (!$historyModal.hidden) return closeHistoryModal();
    if (!$authModal.hidden) return closeAuthModal();
    if (!$charModal.hidden) return closeCharacterModal();
    if (!$modal.hidden) return closeModal(true);
    if ($sideDrawer && !$sideDrawer.hidden) return closeSideDrawer();
    if (searchOpen) {
      e.preventDefault();
      if ($q.value || state.search) {
        $q.value = '';
        state.search = '';
        syncSearchUI();
        reloadCatalog();
      }
      setSearchOpen(false, { focus: false });
      return;
    }
  }
  const isSlashKey = (e.key === '/' || e.code === 'Slash' || e.code === 'NumpadDivide') && !e.ctrlKey && !e.metaKey && !e.altKey;
  if (isSlashKey && !isAnyModalOpen() && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    e.stopPropagation();
    setSearchOpen(true, { focus: false });
    requestAnimationFrame(() => {
      $q.focus();
      $q.select();
    });
  }
});

let scrollTick = false;
window.addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    $toTop.classList.toggle('show', window.scrollY > 500);
    maybeTriggerInfiniteScroll();
    scrollTick = false;
  });
}, { passive: true });
$toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

// --- Умный жест «Назад» на телефоне (History API для всех оверлеев) ---
let overlayHistoryDepth = 0;
let suppressNextPop = false;

function pushOverlayHistory(name) {
  try {
    history.pushState({ aniOverlay: name, depth: overlayHistoryDepth + 1 }, '', location.href);
    overlayHistoryDepth += 1;
  } catch {}
}

function popOverlayHistory() {
  if (overlayHistoryDepth <= 0) return;
  overlayHistoryDepth -= 1;
  suppressNextPop = true;
  try {
    history.back();
  } catch {
    suppressNextPop = false;
  }
}

window.addEventListener('popstate', () => {
  if (suppressNextPop) {
    suppressNextPop = false;
    return;
  }
  if (overlayHistoryDepth > 0) overlayHistoryDepth -= 1;
  if ($confirmModal && !$confirmModal.hidden) return closeConfirmDialog(true);
  if ($epRevModal && !$epRevModal.hidden) return closeEpReviewsModal(true);
  if ($onboardModal && !$onboardModal.hidden) return closeOnboardModal(true);
  if ($tcopyModal && !$tcopyModal.hidden) return closeTitleCopyModal(true);
  if (!$lightbox.hidden) return closeLightbox();
  if (!$charModal.hidden) return closeCharacterModal();
  if (!$cropModal.hidden) return closeCropModal();
  if ($adminModal && !$adminModal.hidden) return closeAdminModal(true);
  if (!$authModal.hidden) return closeAuthModal(true);
  if (!$modal.hidden) {
    skipNextHashApply = true;
    closeModal(true, true);
    setTimeout(() => { skipNextHashApply = false; }, 120);
    return;
  }
  if ($fbModal && !$fbModal.hidden) return closeFeedbackModal();
  if ($shareModal && !$shareModal.hidden) return closeShareModal();
  if ($shikiModal && !$shikiModal.hidden) return closeShikiImportModal();
  if (!$historyModal.hidden) return closeHistoryModal();
  if ($sideDrawer && !$sideDrawer.hidden) return closeSideDrawer(true);
});

// --- Окошко раздельного копирования названий тайтла ---
const $tcopyModal = document.getElementById('title-copy-modal');
const $tcopyList = document.getElementById('tcopy-list');

function buildTitleVariants(detail) {
  const raw = [
    detail.title,
    detail.titleRu,
    detail.titleEn,
    ...(detail.altTitles || []),
  ].map(s => String(s || '').trim()).filter(Boolean);

  const unique = [];
  const seen = new Set();
  for (const s of raw) {
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(s);
  }

  let latinCount = 0;
  return unique.map(text => {
    let lang = 'Название';
    if (/[А-Яа-яЁё]/.test(text)) {
      lang = 'Русское название';
    } else if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text)) {
      lang = 'Оригинал';
    } else {
      latinCount += 1;
      lang = latinCount === 1 ? 'Английское / Ромадзи' : 'Другое латиницей';
    }
    return { lang, text };
  });
}

function openTitleCopyModal(detail) {
  if (!$tcopyModal || !$tcopyList) return;
  const variants = buildTitleVariants(detail);
  if (variants.length <= 1) {
    if (variants[0]) copyTextWithToast(variants[0].text);
    return;
  }
  $tcopyList.innerHTML = variants.map(v => `
    <button type="button" class="title-copy-row" data-copy-item="${esc(v.text)}">
      <span class="title-copy-info">
        <span class="title-copy-lang">${esc(v.lang)}</span>
        <span class="title-copy-val">${esc(v.text)}</span>
      </span>
      <span class="title-copy-pill">Скопировать</span>
    </button>`).join('');
  if ($tcopyModal.hidden) pushOverlayHistory('title-copy');
  $tcopyModal.hidden = false;
}

function closeTitleCopyModal(fromPop = false) {
  if (!$tcopyModal || $tcopyModal.hidden) return;
  $tcopyModal.hidden = true;
  if (!fromPop) popOverlayHistory();
}

document.getElementById('tcopy-close')?.addEventListener('click', () => closeTitleCopyModal());
$tcopyModal?.addEventListener('click', e => {
  if (e.target === $tcopyModal) return closeTitleCopyModal();
  const row = e.target.closest('[data-copy-item]');
  if (row) {
    copyTextWithToast(row.dataset.copyItem);
    closeTitleCopyModal();
  }
});

// --- Административная панель (видна и доступна только администратору) ---
const $adminModal = document.getElementById('admin-modal');
const $adminBody = document.getElementById('admin-body');
const $adminFbCnt = document.getElementById('admin-fb-cnt');
const $adminUsersCnt = document.getElementById('admin-users-cnt');

const adminState = {
  tab: 'feedback',
  statusFilter: 'all',
  topicFilter: 'all',
  userQuery: '',
  loading: false,
  error: '',
  permDenied: false,
  feedback: [],
  users: [],
};

function clearAdminSession() {
  closeAdminModal();
  Object.assign(adminState, { feedback: [], users: [], userQuery: '', loading: false, error: '', permDenied: false });
  $adminBody?.replaceChildren();
  if ($adminFbCnt) $adminFbCnt.textContent = '0';
  if ($adminUsersCnt) $adminUsersCnt.textContent = '0';
}

function fmtAdminDate(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

async function loadAdminData() {
  if (!authState.isAdmin) return;
  const sessionUid = authState.user?.uid;
  const sessionIsCurrent = () => authState.isAdmin && authState.user?.uid === sessionUid;
  adminState.loading = true;
  adminState.error = '';
  adminState.permDenied = false;
  renderAdminBody();
  try {
    const [fbRows, userRows] = await Promise.all([
      fetchAdminFeedback(),
      fetchAdminUsers(),
    ]);
    if (!sessionIsCurrent()) return;
    adminState.feedback = fbRows;
    adminState.users = userRows;
    if ($adminFbCnt) $adminFbCnt.textContent = String(fbRows.length);
    if ($adminUsersCnt) $adminUsersCnt.textContent = String(userRows.length);
  } catch (err) {
    if (!sessionIsCurrent()) return;
    adminState.permDenied = err?.code === 'permission-denied';
    adminState.error = adminState.permDenied
      ? 'База данных ещё не разрешила чтение для администратора. Обновите правила доступа в консоли проекта один раз.'
      : (err?.message || 'Не удалось загрузить данные.');
  } finally {
    if (sessionIsCurrent()) {
      adminState.loading = false;
      renderAdminBody();
    }
  }
}

function renderAdminBody() {
  if (!$adminBody) return;
  document.querySelectorAll('[data-admin-tab]').forEach(btn => {
    btn.setAttribute('aria-selected', String(btn.dataset.adminTab === adminState.tab));
  });

  if (adminState.loading) {
    $adminBody.innerHTML = '<div class="history-empty">Загрузка данных из облака…</div>';
    return;
  }

  if (adminState.error) {
    $adminBody.innerHTML = `
      <div class="history-empty">
        <p style="margin:0 0 12px">${esc(adminState.error)}</p>
        <button type="button" class="btn-primary" id="admin-retry-btn">Обновить</button>
      </div>`;
    document.getElementById('admin-retry-btn')?.addEventListener('click', loadAdminData);
    return;
  }

  if (adminState.tab === 'feedback') {
    const all = adminState.feedback;
    const newCount = all.filter(x => x.status !== 'read').length;
    const readCount = all.length - newCount;
    const filtered = all.filter(item => {
      if (adminState.statusFilter === 'new' && item.status === 'read') return false;
      if (adminState.statusFilter === 'read' && item.status !== 'read') return false;
      if (adminState.topicFilter !== 'all' && item.topic !== adminState.topicFilter) return false;
      return true;
    });

    $adminBody.innerHTML = `
      <div class="admin-stats-row">
        <div class="admin-stat-box"><strong>${all.length}</strong><span>Всего писем</span></div>
        <div class="admin-stat-box"><strong>${newCount}</strong><span>Новых</span></div>
        <div class="admin-stat-box"><strong>${readCount}</strong><span>Прочитанных</span></div>
      </div>
      <div class="admin-filters-bar">
        <div class="admin-filters-group">
          ${[['all', 'Все'], ['new', 'Новые'], ['read', 'Прочитанные']].map(([id, lbl]) =>
            `<button type="button" class="subtab" data-admin-st="${id}" aria-selected="${adminState.statusFilter === id}">${lbl}</button>`
          ).join('')}
        </div>
        <div class="admin-filters-group">
          ${['all', 'Идея', 'Ошибка', 'Вопрос', 'Другое'].map(t =>
            `<button type="button" class="subtab" data-admin-topic="${esc(t)}" aria-selected="${adminState.topicFilter === t}">${t === 'all' ? 'Все темы' : esc(t)}</button>`
          ).join('')}
        </div>
      </div>
      ${filtered.length ? filtered.map(item => `
        <article class="admin-card ${item.status === 'read' ? '' : 'is-new'}">
          <div class="admin-card-head">
            <div class="admin-card-meta">
              <span class="admin-topic-pill">${esc(item.topic)}</span>
              <span class="admin-status-pill ${item.status === 'read' ? 'is-read' : ''}">${item.status === 'read' ? 'Прочитано' : 'Новое'}</span>
              <span>${esc(fmtAdminDate(item.createdAt))}</span>
            </div>
            <div class="admin-card-meta">
              ${item.authorName || item.authorEmail ? `<span>${esc(item.authorName || item.authorEmail)}</span>` : '<span>Гость</span>'}
              ${item.contact ? `<span>· Контакт: <strong>${esc(item.contact)}</strong></span>` : ''}
            </div>
          </div>
          <p class="admin-card-text">${esc(item.text)}</p>
          <div class="admin-card-actions">
            <span class="util-note">${item.page ? `Раздел: ${esc(item.page)}` : ''}</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="pill-btn" data-admin-toggle-read="${esc(item.id)}" data-next-st="${item.status === 'read' ? 'new' : 'read'}">
                ${item.status === 'read' ? 'Вернуть в новые' : 'Отметить прочитанным'}
              </button>
              <button type="button" class="card-remove-btn" data-admin-del-fb="${esc(item.id)}">Удалить</button>
            </div>
          </div>
        </article>`).join('') : '<div class="history-empty">Писем по выбранному фильтру пока нет.</div>'}`;
    return;
  }

  // Вкладка «Пользователи»
  const users = adminState.users;
  const totalTitles = users.reduce((s, u) => s + u.totalItems, 0);
  const totalFavs = users.reduce((s, u) => s + u.favorites, 0);
  const weekAgo = Date.now() - 7 * 86400 * 1000;
  const activeWeek = users.filter(u => u.updatedAt >= weekAgo).length;
  const q = adminState.userQuery.trim().toLowerCase();
  const filteredUsers = q
    ? users.filter(u =>
      u.nickname.toLowerCase().includes(q)
      || (u.email || '').toLowerCase().includes(q)
      || u.uid.toLowerCase().includes(q)
    )
    : users;

  $adminBody.innerHTML = `
    <div class="admin-stats-row">
      <div class="admin-stat-box"><strong>${users.length}</strong><span>Аккаунтов в облаке</span></div>
      <div class="admin-stat-box"><strong>${activeWeek}</strong><span>Активны за 7 дней</span></div>
      <div class="admin-stat-box"><strong>${totalTitles}</strong><span>Тайтлов в списках</span></div>
      <div class="admin-stat-box"><strong>${totalFavs}</strong><span>В «Любимом»</span></div>
    </div>
    <div class="admin-filters-bar">
      <input type="search" class="admin-search-input" id="admin-user-search" placeholder="Поиск по нику или почте…" value="${esc(adminState.userQuery)}">
      <span class="util-note">Показано: ${filteredUsers.length} из ${users.length}</span>
    </div>
    ${filteredUsers.length ? filteredUsers.map(u => {
      const letter = (u.nickname || 'П')[0].toUpperCase();
      return `
        <div class="admin-user-row">
          <div class="admin-user-main">
            <div class="admin-user-av">${safeImageUrl(u.avatar) ? `<img src="${esc(safeImageUrl(u.avatar))}" alt="">` : esc(letter)}</div>
            <div>
              <strong>${esc(u.nickname)}</strong>
              <div class="util-note">${u.email ? `${esc(u.email)} · ` : ''}Обновлён: ${esc(fmtAdminDate(u.updatedAt))}</div>
            </div>
          </div>
          <div class="admin-card-meta">
            <span class="admin-topic-pill">Тайтлов: ${u.totalItems}</span>
            <span class="admin-status-pill">Просмотрено: ${u.completed}</span>
            <span class="admin-status-pill is-read">Любимых: ${u.favorites}</span>
          </div>
        </div>`;
    }).join('') : '<div class="history-empty">Пользователи не найдены.</div>'}`;

  document.getElementById('admin-user-search')?.addEventListener('input', e => {
    adminState.userQuery = e.target.value;
    renderAdminBody();
    const inp = document.getElementById('admin-user-search');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });
}

function openAdminModal() {
  if (!$adminModal || !authState.isAdmin) return;
  if ($adminModal.hidden) pushOverlayHistory('admin');
  $adminModal.hidden = false;
  document.body.style.overflow = 'hidden';
  loadAdminData();
}

function closeAdminModal(fromPop = false) {
  if (!$adminModal || $adminModal.hidden) return;
  $adminModal.hidden = true;
  if ($modal.hidden && $authModal.hidden) document.body.style.overflow = '';
  if (!fromPop) popOverlayHistory();
}

$drawerAdminBtn?.addEventListener('click', () => {
  closeSideDrawer();
  openAdminModal();
});
document.getElementById('admin-modal-close')?.addEventListener('click', () => closeAdminModal());
document.getElementById('admin-refresh-btn')?.addEventListener('click', loadAdminData);
$adminModal?.addEventListener('click', e => {
  if (e.target === $adminModal) return closeAdminModal();
  const tabBtn = e.target.closest('[data-admin-tab]');
  if (tabBtn) {
    adminState.tab = tabBtn.dataset.adminTab;
    renderAdminBody();
    return;
  }
  const stBtn = e.target.closest('[data-admin-st]');
  if (stBtn) {
    adminState.statusFilter = stBtn.dataset.adminSt;
    renderAdminBody();
    return;
  }
  const topBtn = e.target.closest('[data-admin-topic]');
  if (topBtn) {
    adminState.topicFilter = topBtn.dataset.adminTopic;
    renderAdminBody();
    return;
  }
  const readBtn = e.target.closest('[data-admin-toggle-read]');
  if (readBtn) {
    const id = readBtn.dataset.adminToggleRead;
    const nextSt = readBtn.dataset.nextSt;
    readBtn.disabled = true;
    updateAdminFeedbackStatus(id, nextSt)
      .then(() => {
        const item = adminState.feedback.find(x => x.id === id);
        if (item) item.status = nextSt;
        renderAdminBody();
        showToast(nextSt === 'read' ? 'Письмо отмечено прочитанным' : 'Письмо возвращено в новые');
      })
      .catch(err => {
        readBtn.disabled = false;
        showToast(err?.message || 'Не удалось обновить статус');
      });
    return;
  }
  const delBtn = e.target.closest('[data-admin-del-fb]');
  if (delBtn) {
    const id = delBtn.dataset.adminDelFb;
    if (!confirm('Удалить это письмо без возможности восстановления?')) return;
    delBtn.disabled = true;
    deleteAdminFeedback(id)
      .then(() => {
        adminState.feedback = adminState.feedback.filter(x => x.id !== id);
        if ($adminFbCnt) $adminFbCnt.textContent = String(adminState.feedback.length);
        renderAdminBody();
        showToast('Письмо удалено');
      })
      .catch(err => {
        delBtn.disabled = false;
        showToast(err?.message || 'Не удалось удалить письмо');
      });
  }
});

// --- Окно подтверждения важных действий (1 этап для «Убрать из списка», 3 этапа для сброса профиля) ---
const $confirmModal = document.getElementById('confirm-modal');
const $epRevModal = document.getElementById('ep-reviews-modal');
const $epRevModalKind = document.getElementById('ep-rev-modal-kind');
const $epRevModalTitle = document.getElementById('ep-rev-modal-title');
const $epRevModalBody = document.getElementById('ep-rev-modal-body');
const $epRevClose = document.getElementById('ep-rev-close');
const $epRevOpenTitle = document.getElementById('ep-rev-open-title');
let epRevModalItem = null;

function mountEpisodeReviewsPanel($container, item, uiState, onUpdated) {
  if (!$container || !item?.key) return;
  $container._epRevCtx = { item, uiState, onUpdated };
  const getCtx = () => $container._epRevCtx;

  const render = () => {
    const ctx = getCtx();
    if (!ctx?.item?.key) return;
    $container.innerHTML = renderEpisodeReviewsHTML(ctx.item, ctx.uiState);
  };

  render();
  if ($container.dataset.epRevWired === '1') return;
  $container.dataset.epRevWired = '1';

  const noteTimers = new Map();
  const updateSummaryAndRow = $row => {
    const ctx = getCtx();
    if (!ctx?.item?.key) return;
    const stats = getEpisodeReviewStats(ctx.item.key);
    const $rated = $container.querySelector('[data-ep-rev-rated]');
    const $avg = $container.querySelector('[data-ep-rev-avg]');
    const $total = $container.querySelector('[data-ep-rev-total]');
    const $ratedFilter = $container.querySelector('[data-ep-rev-filter="rated"]');
    if ($rated) $rated.textContent = String(stats.ratedCount);
    if ($avg) $avg.textContent = stats.avgScore ? `★ ${stats.avgScore}` : '—';
    if ($total) $total.textContent = String(stats.count);
    if ($ratedFilter) $ratedFilter.textContent = `С оценкой / отзывом (${stats.count})`;
    if ($row) {
      const scoreVal = Number($row.querySelector('[data-ep-rev-score]')?.value) || 0;
      const noteVal = ($row.querySelector('[data-ep-rev-note]')?.value || '').trim();
      $row.classList.toggle('is-reviewed', scoreVal > 0 || noteVal.length > 0);
    }
    ctx.onUpdated?.();
  };

  const jumpToEpisode = rawVal => {
    const ctx = getCtx();
    if (!ctx) return;
    const ep = Math.max(1, Math.min(20000, Math.floor(Number(String(rawVal || '').replace(/\D/g, '')) || 0)));
    if (!ep) return;
    ctx.uiState.filter = 'all';
    ctx.uiState.jumpEp = Math.max(ctx.uiState.jumpEp || 0, ep);
    ctx.uiState.page = Math.floor((ep - 1) / 25);
    render();
    requestAnimationFrame(() => {
      const $row = $container.querySelector(`[data-ep-rev-row="${ep}"]`);
      $row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      $row?.querySelector('.ep-rev-score')?.focus({ preventScroll: true });
    });
  };

  $container.addEventListener('click', e => {
    const ctx = getCtx();
    if (!ctx) return;
    const filterBtn = e.target.closest('[data-ep-rev-filter]');
    if (filterBtn) {
      ctx.uiState.filter = filterBtn.dataset.epRevFilter === 'rated' ? 'rated' : 'all';
      ctx.uiState.page = 0;
      render();
      return;
    }
    const pageBtn = e.target.closest('[data-ep-rev-page]');
    if (pageBtn) {
      ctx.uiState.page = Number(pageBtn.dataset.epRevPage) || 0;
      render();
      return;
    }
    if (e.target.closest('.ep-rev-jump-btn')) {
      jumpToEpisode($container.querySelector('.ep-rev-jump-input')?.value);
    }
  });

  $container.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.classList.contains('ep-rev-jump-input')) {
      e.preventDefault();
      jumpToEpisode(e.target.value);
    }
  });

  $container.addEventListener('change', e => {
    const sel = e.target.closest('[data-ep-rev-score]');
    const ctx = getCtx();
    if (!sel || !ctx?.item?.key) return;
    const ep = Number(sel.dataset.epRevScore);
    const score = Number(sel.value) || 0;
    const $row = sel.closest('[data-ep-rev-row]');
    setEpisodeReview(ctx.item.key, ep, { score });
    if (ctx.uiState.filter === 'rated' && score === 0 && !($row?.querySelector('[data-ep-rev-note]')?.value || '').trim()) {
      render();
      ctx.onUpdated?.();
    } else {
      updateSummaryAndRow($row);
    }
  });

  $container.addEventListener('input', e => {
    const ta = e.target.closest('[data-ep-rev-note]');
    const ctx = getCtx();
    if (!ta || !ctx?.item?.key) return;
    const ep = Number(ta.dataset.epRevNote);
    const $row = ta.closest('[data-ep-rev-row]');
    clearTimeout(noteTimers.get(ep));
    noteTimers.set(ep, setTimeout(() => {
      noteTimers.delete(ep);
      const cur = getCtx();
      if (!cur?.item?.key) return;
      setEpisodeReview(cur.item.key, ep, { note: ta.value });
      updateSummaryAndRow($row);
    }, 400));
  });

  $container.addEventListener('focusout', e => {
    const ta = e.target.closest('[data-ep-rev-note]');
    const ctx = getCtx();
    if (!ta || !ctx?.item?.key) return;
    const ep = Number(ta.dataset.epRevNote);
    if (noteTimers.has(ep)) {
      clearTimeout(noteTimers.get(ep));
      noteTimers.delete(ep);
    }
    const $row = ta.closest('[data-ep-rev-row]');
    setEpisodeReview(ctx.item.key, ep, { note: ta.value });
    updateSummaryAndRow($row);
  });
}

function openEpReviewsModal(item) {
  if (!$epRevModal || !$epRevModalBody || !item?.key) return;
  epRevModalItem = item;
  const isRead = isReadMedia(item);
  if ($epRevModalKind) $epRevModalKind.textContent = isRead ? 'Главы' : 'Серии';
  if ($epRevModalTitle) $epRevModalTitle.textContent = item.title || 'Тайтл';
  const epRevState = {
    filter: 'all',
    page: Math.floor(Math.max(0, (Number(item.watchedEp) || 1) - 1) / 25),
    jumpEp: 0,
  };
  mountEpisodeReviewsPanel($epRevModalBody, item, epRevState, () => updateCardEpReviewBadge(item.key));
  if ($epRevModal.hidden) pushOverlayHistory('ep-reviews');
  $epRevModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeEpReviewsModal(fromPop = false) {
  if (!$epRevModal || $epRevModal.hidden) return;
  $epRevModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
  if (!fromPop) popOverlayHistory();
}

$epRevClose?.addEventListener('click', () => closeEpReviewsModal());
$epRevModal?.addEventListener('click', e => {
  if (e.target === $epRevModal) closeEpReviewsModal();
});
$epRevOpenTitle?.addEventListener('click', () => {
  const item = epRevModalItem;
  closeEpReviewsModal();
  if (item) openModal(item.source || 'shiki', item.id, true, { mediaType: item.mediaType, preview: item });
});
const $confirmStep = document.getElementById('confirm-step');
const $confirmTitle = document.getElementById('confirm-title');
const $confirmDesc = document.getElementById('confirm-desc');
const $confirmOk = document.getElementById('confirm-ok');
let confirmCfg = null;
let confirmStepIdx = 0;

function renderConfirmStep() {
  if (!confirmCfg) return;
  const step = confirmCfg.steps[confirmStepIdx];
  if (!step) return;
  if ($confirmStep) {
    $confirmStep.hidden = !step.badge;
    $confirmStep.textContent = step.badge || '';
  }
  if ($confirmTitle) $confirmTitle.textContent = step.title || 'Подтвердите действие';
  if ($confirmDesc) $confirmDesc.textContent = step.desc || '';
  if ($confirmOk) $confirmOk.textContent = step.okLabel || 'Подтвердить';
}

function openConfirmDialog({ steps, onConfirm }) {
  if (!$confirmModal || !steps?.length) return;
  confirmCfg = { steps, onConfirm };
  confirmStepIdx = 0;
  renderConfirmStep();
  if ($confirmModal.hidden) pushOverlayHistory('confirm');
  $confirmModal.hidden = false;
  requestAnimationFrame(() => $confirmOk?.focus());
}

function closeConfirmDialog(fromPop = false) {
  if (!$confirmModal || $confirmModal.hidden) return;
  $confirmModal.hidden = true;
  confirmCfg = null;
  confirmStepIdx = 0;
  if (!fromPop) popOverlayHistory();
}

function askConfirmRemove(title, onConfirm) {
  openConfirmDialog({
    steps: [
      {
        badge: 'Подтверждение',
        title: 'Убрать из списка?',
        desc: `Вы точно хотите убрать «${title || 'этот тайтл'}» из своих списков? Статус, серии и дата просмотра будут сняты, а ваш личный комментарий сохранится.`,
        okLabel: 'Да, убрать',
      },
    ],
    onConfirm,
  });
}

document.getElementById('confirm-close')?.addEventListener('click', () => closeConfirmDialog());
document.getElementById('confirm-cancel')?.addEventListener('click', () => closeConfirmDialog());
$confirmModal?.addEventListener('click', e => {
  if (e.target === $confirmModal) closeConfirmDialog();
});
$confirmOk?.addEventListener('click', () => {
  if (!confirmCfg) return;
  if (confirmStepIdx < confirmCfg.steps.length - 1) {
    confirmStepIdx += 1;
    renderConfirmStep();
    return;
  }
  const cb = confirmCfg.onConfirm;
  closeConfirmDialog();
  if (typeof cb === 'function') cb();
});

// --- Приветственная инструкция при первом заходе ---
const ONBOARD_KEY = 'aninovinki_onboard_v1';
const $onboardModal = document.getElementById('onboard-modal');

function openOnboardModal() {
  if (!$onboardModal) return;
  if ($onboardModal.hidden) pushOverlayHistory('onboard');
  $onboardModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeOnboardModal(fromPop = false) {
  if (!$onboardModal || $onboardModal.hidden) return;
  try { localStorage.setItem(ONBOARD_KEY, '1'); } catch {}
  $onboardModal.hidden = true;
  if ($modal.hidden && $authModal.hidden && (!$adminModal || $adminModal.hidden)) {
    document.body.style.overflow = '';
  }
  if (!fromPop) popOverlayHistory();
}

document.getElementById('onboard-close')?.addEventListener('click', () => closeOnboardModal());
document.getElementById('onboard-start-btn')?.addEventListener('click', () => closeOnboardModal());
$onboardModal?.addEventListener('click', e => {
  if (e.target === $onboardModal) closeOnboardModal();
});
document.getElementById('drawer-guide-btn')?.addEventListener('click', () => {
  closeSideDrawer();
  openOnboardModal();
});

// --- Всплывающий предпросмотр при долгом наведении на карточку (ПК) ---
const $hoverPreview = document.getElementById('hover-preview');
let hpTimer = null;
let hpCtrl = null;
let hpActiveCard = null;
const hpDetailCache = new Map();

function hideHoverPreview() {
  clearTimeout(hpTimer);
  hpTimer = null;
  if (hpCtrl) { hpCtrl.abort(); hpCtrl = null; }
  if (hpActiveCard) hpActiveCard.classList.remove('is-hp-target');
  hpActiveCard = null;
  if (!$hoverPreview) return;
  $hoverPreview.classList.remove('is-show');
  $hoverPreview.hidden = true;
}

function stripPlainDesc(html) {
  if (!html) return '';
  return String(html)
    .replace(/<details[\s\S]*?<\/details>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderHoverPreviewHTML(base, detail) {
  const d = detail || base;
  const title = d.title || base.title || '';
  const poster = d.posterLarge || d.poster || base.poster || '';
  const isRead = isReadMedia(d.mediaType || base.mediaType || state.media);
  const studioLabel = isRead ? 'Издатель' : 'Студия';
  const studios = (detail?.studios || []).filter(Boolean).slice(0, 2).join(', ');
  const authors = (detail?.authors || []).filter(Boolean).slice(0, 2).join(', ');
  const directors = (detail?.directors || []).filter(Boolean).slice(0, 2).join(', ');
  const genres = (detail?.genres || base.genres || []).map(g => g?.ru || g).filter(Boolean).slice(0, 5);
  const desc = stripPlainDesc(detail?.descriptionHtml || '');
  const metaParts = [
    d.seasonRu || d.airedRu || '',
    d.format || '',
    d.statusRu || '',
    !isRead && d.episodes ? `${d.episodes} эп.` : '',
    detail?.ratingRu ? detail.ratingRu.split(' ')[0] : '',
  ].filter(Boolean);

  const infoLines = [
    studios ? `<div class="hp-studio"><span>${studioLabel}:</span> <strong>${esc(studios)}</strong></div>` : '',
    authors ? `<div class="hp-studio"><span>${isRead ? 'Автор' : 'Автор оригинала'}:</span> <strong>${esc(authors)}</strong></div>` : '',
    !isRead && directors ? `<div class="hp-studio"><span>Режиссёр:</span> <strong>${esc(directors)}</strong></div>` : '',
  ].filter(Boolean).join('');

  return `
    <div class="hp-top">
      <img class="hp-poster" src="${esc(poster)}" alt="" loading="eager">
      <div class="hp-head">
        <div class="hp-title">${esc(title)}</div>
        ${d.score ? `<span class="hp-score">★ ${Number(d.score).toFixed(1)}</span>` : ''}
        ${metaParts.length ? `<div class="hp-meta">${esc(metaParts.join(' · '))}</div>` : ''}
        ${isRead ? `<div class="hp-meta" data-hover-chapters>${esc(readingChapterBadge({ ...base, ...d, key: base.key, episodes: d.episodes || base.episodes, episodesAired: d.episodesAired || base.episodesAired }))}</div>` : ''}
        ${infoLines || (!detail ? `<div class="hp-studio hp-muted">Загрузка подробностей…</div>` : '')}
      </div>
    </div>
    ${genres.length ? `<div class="hp-genres">${genres.map(g => `<span>${esc(g)}</span>`).join('')}</div>` : ''}
    ${desc ? `<p class="hp-desc">${esc(desc.slice(0, 220))}${desc.length > 220 ? '…' : ''}</p>` : ''}
  `;
}

function positionHoverPreview(cardEl) {
  if (!$hoverPreview || !cardEl) return;
  const rect = cardEl.getBoundingClientRect();
  const pw = 340;
  const ph = $hoverPreview.offsetHeight || 240;
  let left = rect.right + 12;
  if (left + pw > window.innerWidth - 12) {
    left = rect.left - pw - 12;
  }
  if (left < 12) {
    left = Math.max(12, Math.min(window.innerWidth - pw - 12, rect.left + (rect.width - pw) / 2));
  }
  let top = rect.top + (rect.height - ph) / 2;
  top = Math.max(70, Math.min(window.innerHeight - ph - 14, top));
  $hoverPreview.style.left = `${Math.round(left)}px`;
  $hoverPreview.style.top = `${Math.round(top)}px`;
}

const canHoverFine = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

$grid?.addEventListener('pointerover', e => {
  if (!canHoverFine() || !$hoverPreview || isAnyModalOpen() || document.documentElement.dataset.density === 'list') return;
  const card = e.target.closest('article.card');
  if (!card || card === hpActiveCard) return;
  if (e.target.closest('.list-quick-btn, .card-progress')) return;
  const key = card.dataset.cardKey;
  const base = cardIndex.get(key) || getListEntry(key);
  if (!base) return;

  hideHoverPreview();
  hpActiveCard = card;
  hpTimer = setTimeout(() => {
    if (hpActiveCard !== card || isAnyModalOpen()) return;
    const openBtn = card.querySelector('.card-open');
    const src = openBtn?.dataset.source || base.source;
    const id = openBtn?.dataset.id || base.id;
    const mt = openBtn?.dataset.media || base.mediaType || state.media;
    const byMal = openBtn?.dataset.byMal === '1';
    const dKey = `${src}:${mt}:${id}`;
    const cached = hpDetailCache.get(dKey) || null;

    $hoverPreview.innerHTML = renderHoverPreviewHTML(base, cached);
    $hoverPreview.hidden = false;
    card.classList.add('is-hp-target');
    positionHoverPreview(card);
    requestAnimationFrame(() => $hoverPreview.classList.add('is-show'));

    if (!cached && src && id) {
      hpCtrl = new AbortController();
      const operation = src === 'lib' ? resolveLibCatalogDetail(base, hpCtrl.signal)
        : src === 'manual' ? Promise.resolve(base) : fetchAnimeDetail(src, id, hpCtrl.signal, { mediaType: mt, byMalId: byMal });
      operation
        .then(detail => {
          detail ||= base;
          hpDetailCache.set(dKey, detail);
          if (hpActiveCard !== card || $hoverPreview.hidden) return;
          $hoverPreview.innerHTML = renderHoverPreviewHTML(base, detail);
          positionHoverPreview(card);
        })
        .catch(() => {
          if (hpActiveCard !== card || $hoverPreview.hidden) return;
          $hoverPreview.innerHTML = renderHoverPreviewHTML(base, base);
        });
    }
  }, 460);
});

$grid?.addEventListener('pointerout', e => {
  if (!hpActiveCard) return;
  const next = e.relatedTarget;
  if (next && hpActiveCard.contains(next)) return;
  hideHoverPreview();
});
$grid?.addEventListener('click', hideHoverPreview, true);
window.addEventListener('scroll', hideHoverPreview, { passive: true });

// --- Уведомления о выходе новых серий ---
const $notifBtn = document.getElementById('notif-btn');
const $notifBadge = document.getElementById('notif-badge');
const $notifModal = document.getElementById('notif-modal');
const $notifClose = document.getElementById('notif-close');
const $notifBody = document.getElementById('notif-body');
const $notifBrowserBtn = document.getElementById('notif-browser-btn');
const $notifCheckBtn = document.getElementById('notif-check-btn');
const $notifReadBtn = document.getElementById('notif-read-btn');
const $notifClearBtn = document.getElementById('notif-clear-btn');

const stopAll = document.getElementById('notif-stop-all');
const stopReview = document.getElementById('notif-stop-review');
const stopMessage = document.getElementById('notif-stop-message');
const stopNext = document.getElementById('notif-stop-next');
const stopCancel = document.getElementById('notif-stop-cancel');
let stopStep = 0;

function renderStopControls() {
  const count = Object.values(userList).filter(entry => entry.notifyEp !== false).length;
  if (!count) stopStep = 0;
  stopAll.hidden = !count || stopStep > 0;
  stopReview.hidden = !stopStep;
  stopMessage.textContent = stopStep === 1
    ? `Шаг 1 из 2. Тайтлов с включённой подпиской: ${count}. Отключить их все?`
    : 'Шаг 2 из 2. Вы перестанете получать уведомления о новых сериях и главах. Подтвердить отключение?';
  stopNext.classList.toggle('btn-danger', stopStep === 2);
  stopNext.classList.toggle('btn-primary', stopStep !== 2);
  stopNext.textContent = stopStep === 1 ? 'Продолжить' : 'Отключить все подписки';
}

stopAll.addEventListener('click', () => {
  stopStep = 1;
  renderStopControls();
  stopCancel.focus();
});
stopCancel.addEventListener('click', () => {
  stopStep = 0;
  renderStopControls();
  stopAll.focus();
});
stopNext.addEventListener('click', () => {
  if (stopStep === 1) {
    stopStep = 2;
    renderStopControls();
    stopCancel.focus();
  } else if (stopStep === 2) {
    disableAllEntryNotifications();
    stopStep = 0;
    $grid.querySelectorAll('[data-card-notify]').forEach(button => {
      const entry = getListEntry(button.dataset.cardNotify);
      button.parentElement.innerHTML = notificationButton(entry, entry);
    });
    renderNotifModal();
    $notifClose.focus();
    showToast('Подписки всех тайтлов отключены');
  }
});

function getTrackedOngoingEntries() {
  return Object.values(userList).filter(entry => canTrackEpisodes(entry)
    && !['dropped', 'completed'].includes(entry.listStatus) && entry.notifyEp !== false);
}

function updateNotifBadge() {
  const count = getUnreadNotifCount();
  if ($notifBadge) {
    $notifBadge.hidden = count <= 0;
    $notifBadge.textContent = count > 99 ? '99+' : String(count);
  }
  $notifBtn?.classList.toggle('has-unread', count > 0);
}

function syncNotifToolbarUI() {
  const st = getNotifState();
  const hasPerm = typeof Notification !== 'undefined' && Notification.permission === 'granted';
  const browserOn = Boolean(st.browserEnabled && hasPerm);
  if ($notifBrowserBtn) {
    const lbl = document.getElementById('notif-browser-label');
    if (lbl) lbl.textContent = browserOn ? 'Push в браузере: Вкл' : 'Push в браузере: Выкл';
    $notifBrowserBtn.classList.toggle('is-active', browserOn);
  }
  const hasItems = st.items.length > 0;
  const hasUnread = st.items.some(it => !it.read);
  if ($notifReadBtn) $notifReadBtn.hidden = !hasUnread;
  if ($notifClearBtn) $notifClearBtn.hidden = !hasItems;
}

function formatNotifTime(ts) {
  const diff = Math.max(0, Date.now() - (Number(ts) || 0));
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин. назад`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ч. назад`;
  const days = Math.floor(hrs / 24);
  return `${days} дн. назад`;
}

function renderNotifModal() {
  if (!$notifBody) return;
  syncNotifToolbarUI();
  renderStopControls();
  const st = getNotifState();
  const tracked = getTrackedOngoingEntries();
  const seenUpcoming = new Set();
  const upcoming = tracked
    .filter(e => e.nextEpisodeAt && new Date(e.nextEpisodeAt).getTime() > Date.now() - 60000)
    .sort((a, b) => new Date(a.nextEpisodeAt) - new Date(b.nextEpisodeAt))
    .filter(e => {
      const media = e.mediaType || 'anime';
      const idKey = e.shikiId || e.malId ? `${media}:id:${e.shikiId || e.malId}` : '';
      const titleKey = `${media}:t:${String(e.titleRu || e.title || '').normalize('NFKC').toLowerCase().trim()}`;
      if ((idKey && seenUpcoming.has(idKey)) || seenUpcoming.has(titleKey)) return false;
      if (idKey) seenUpcoming.add(idKey);
      seenUpcoming.add(titleKey);
      return true;
    })
    .slice(0, 6);

  const itemsHtml = st.items.length
    ? `<ul class="notif-list">
        ${st.items.map(it => `
          <li>
            <button type="button" class="notif-item ${it.read ? 'is-read' : 'is-unread'}"
              data-notif-id="${esc(it.id)}" data-notif-media="${esc(it.mediaType || 'anime')}"
              data-notif-source="${esc(it.source || 'shiki')}"
              data-notif-open-id="${esc(it.openId)}">
              <img class="notif-poster" src="${esc(notifCover(it))}" alt="" loading="lazy" data-image-fallback="poster">
              <span class="notif-info">
                <span class="notif-item-title">${esc(it.title)}</span>
                <span class="notif-item-meta">
                  <span class="notif-item-ep-pill">${esc(releaseLabel(it))}${it.totalEp ? ` из ${esc(String(it.totalEp))}` : ''}</span>
                  <span class="notif-item-time">${esc(formatNotifTime(it.at))}</span>
                </span>
              </span>
              ${!it.read ? '<span class="notif-dot" aria-label="Непрочитано"></span>' : ''}
            </button>
          </li>
        `).join('')}
      </ul>`
    : `<div class="notif-empty">
        <p><strong>Пока новых выпусков нет</strong></p>
        <p>Включите уведомления на карточке тайтла. Подписок: <strong>${tracked.length}</strong>.</p>
      </div>`;

  const upcomingHtml = upcoming.length
    ? `<div class="notif-upcoming">
        <div class="notif-sec-title">Скоро выйдут в вашем списке</div>
        <ul class="notif-upcoming-list">
          ${upcoming.map(e => {
            const cd = formatCountdown(e.nextEpisodeAt);
            const nextNum = (Number(e.episodesAired) || 0) + 1;
            return `
              <li>
                <button type="button" class="notif-up-row" data-notif-source="shiki" data-notif-open-id="${esc(e.shikiId || e.malId || e.id)}">
                  <img class="notif-poster" src="${esc(notifCover(e))}" alt="" loading="lazy" data-image-fallback="poster">
                  <span class="notif-up-name">${esc(e.titleRu || e.title)}</span>
                  <span class="notif-up-meta">${nextNum} серия · ${esc(cd || 'скоро')}</span>
                </button>
              </li>`;
          }).join('')}
        </ul>
      </div>`
    : '';

  $notifBody.innerHTML = itemsHtml + upcomingHtml;
}

function notifCover(item) {
  return safeImageUrl(item.poster) || safeImageUrl(getListEntry(item.key)?.poster) || PLACEHOLDER_SVG;
}

function openNotifModal() {
  if (!$notifModal) return;
  renderNotifModal();
  $notifModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeNotifModal() {
  if (!$notifModal) return;
  stopStep = 0;
  $notifModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

let checkingReleases = false;

async function releaseUpdates(tracked) {
  const updates = new Map();
  const animeByMal = tracked.filter(e => !isReadMedia(e.mediaType) && (e.shikiId || e.malId));
  const ids = [...new Set(animeByMal.map(e => String(e.shikiId || e.malId)))];
  for (let i = 0; i < ids.length; i += 50) {
    const rows = await hydrateShikiTitlesByIds(ids.slice(i, i + 50), undefined, false).catch(() => []);
    const byId = new Map(rows.map(row => [String(row.id), row]));
    for (const entry of animeByMal) {
      const row = byId.get(String(entry.shikiId || entry.malId));
      if (row) updates.set(entry.key, row);
    }
  }
  const remaining = tracked.filter(entry => !updates.has(entry.key));
  for (let i = 0; i < remaining.length; i += 3) {
    await Promise.allSettled(remaining.slice(i, i + 3).map(async entry => {
      const row = await readTitleProgress(entry);
      if (row) updates.set(entry.key, row);
    }));
  }
  return updates;
}

function releaseLabel(item) {
  return isReadMedia(item.mediaType) ? `Доступно глав: ${Number(item.ep)}` : `Вышла серия ${Number(item.ep)}`;
}

async function checkNewEpisodes({ manual = false } = {}) {
  if (checkingReleases) return 0;
  const uid = getAuthState().user?.uid;
  const tracked = getTrackedOngoingEntries();
  if (!tracked.length) {
    if (manual) showToast('В списке нет отслеживаемых онгоингов');
    return 0;
  }
  const now = Date.now();
  if (!manual && now - getNotifState().lastCheckAt < 1000 * 60 * 5) {
    return 0;
  }
  checkingReleases = true;
  try {
    const byKey = await releaseUpdates(tracked);
    if (getAuthState().user?.uid !== uid) return 0;
    const st = getNotifState();
    let addedCount = 0;
    let listUpdated = false;
    const newNotifs = [];

    for (const original of tracked) {
      const ent = getListEntry(original.key);
      if (!ent || ent.notifyEp === false || ['completed','dropped'].includes(ent.listStatus)) continue;
      const fresh = byKey.get(ent.key);
      if (!fresh) continue;
      const finished = ['released','finished'].includes(String(fresh.status || ent.status).toLowerCase());
      const aired = Number(fresh.episodesAired || (finished && fresh.episodes)) || 0;
      if (!aired) continue;
      const prevSeen = st.seenEp[ent.key] !== undefined ? Number(st.seenEp[ent.key]) : (Number(ent.episodesAired) || aired);

      if (aired > prevSeen) {
        const title = fresh.titleRu || ent.titleRu || ent.title;
        const nItem = {
          id: `${ent.key}:ep${aired}:${now}`,
          key: ent.key,
          title,
          poster: fresh.poster || ent.poster || '',
          ep: aired,
          totalEp: fresh.episodes || ent.episodes || null,
          mediaType: ent.mediaType || 'anime',
          source: ent.source,
          openId: ent.id,
          at: now,
          read: false,
        };
        newNotifs.push(nItem);
        addedCount += 1;
      }

      st.seenEp[ent.key] = Math.max(prevSeen, aired);
      if (
        ent.episodesAired !== aired ||
        (fresh.nextEpisodeAt && ent.nextEpisodeAt !== fresh.nextEpisodeAt) ||
        (fresh.status && ent.status !== fresh.status)
      ) {
        ent.episodesAired = aired;
        if (fresh.nextEpisodeAt) ent.nextEpisodeAt = fresh.nextEpisodeAt;
        if (fresh.status) ent.status = fresh.status;
        if (fresh.episodes) ent.episodes = fresh.episodes;
        listUpdated = true;
      }
    }

    if (manual && !byKey.size) { showToast('Не удалось получить данные о выпусках'); return 0; }
    st.lastCheckAt = now;
    if (newNotifs.length) {
      st.items = [...newNotifs, ...st.items].slice(0, 40);
    }
    saveNotifState(st);
    if (listUpdated) persistList(false);
    updateNotifBadge();

    if (newNotifs.length) {
      const first = newNotifs[0];
      showToast(newNotifs.length === 1
        ? `${releaseLabel(first)} · ${first.title}`
        : `Новые выпуски у тайтлов: ${newNotifs.length}`);
      if (st.browserEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        newNotifs.slice(0, 3).forEach(n => {
          try {
            const notif = new Notification(`${n.title} — ${releaseLabel(n)}`, {
              body: `${releaseLabel(n)}${n.totalEp ? ` (${n.ep} из ${n.totalEp})` : ''}. Нажмите, чтобы открыть на АниНовинки.`,
              icon: notifCover(n),
              image: posterSources(getListEntry(n.key) || n, true).src,
              tag: `anv-ep-${n.key}-${n.ep}`,
            });
            notif.onclick = () => {
              window.focus();
              openModal(n.source, n.openId, true, { mediaType: n.mediaType });
              notif.close();
            };
          } catch {}
        });
      }
    } else if (manual) {
      showToast('Пока новых выпусков нет');
    }

    if ($notifModal && !$notifModal.hidden) renderNotifModal();
    return addedCount;
  } catch {
    if (manual) showToast('Не удалось проверить новые выпуски, попробуйте позже');
    return 0;
  } finally {
    checkingReleases = false;
  }
}

$notifBtn?.addEventListener('click', openNotifModal);
$notifClose?.addEventListener('click', closeNotifModal);
$notifModal?.addEventListener('click', e => {
  if (e.target === $notifModal) closeNotifModal();
});
$notifBrowserBtn?.addEventListener('click', async () => {
  if (typeof Notification === 'undefined') {
    showToast('Ваш браузер не поддерживает push-уведомления');
    return;
  }
  const st = getNotifState();
  if (st.browserEnabled && Notification.permission === 'granted') {
    st.browserEnabled = false;
    saveNotifState(st);
    syncNotifToolbarUI();
    showToast('Уведомления браузера выключены');
    return;
  }
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm === 'granted') {
    st.browserEnabled = true;
    saveNotifState(st);
    syncNotifToolbarUI();
    showToast('Уведомления браузера включены!');
  } else {
    showToast('Разрешение на уведомления отклонено в настройках браузера');
  }
});
$notifCheckBtn?.addEventListener('click', async () => {
  if ($notifCheckBtn) $notifCheckBtn.disabled = true;
  await checkNewEpisodes({ manual: true });
  if ($notifCheckBtn) $notifCheckBtn.disabled = false;
});
$notifReadBtn?.addEventListener('click', () => {
  markAllNotifsRead();
  updateNotifBadge();
  renderNotifModal();
  showToast('Все уведомления отмечены прочитанными');
});
$notifClearBtn?.addEventListener('click', () => {
  clearAllNotifs();
  updateNotifBadge();
  renderNotifModal();
});
$notifBody?.addEventListener('click', e => {
  const btn = e.target.closest('[data-notif-open-id]');
  if (!btn) return;
  const nid = btn.dataset.notifId;
  if (nid) markNotifRead(nid);
  updateNotifBadge();
  closeNotifModal();
  openModal(btn.dataset.notifSource || 'shiki', btn.dataset.notifOpenId, true, { mediaType: btn.dataset.notifMedia || 'anime' });
});

updateNotifBadge();
setTimeout(() => { checkNewEpisodes({ manual: false }); }, 3500);
setInterval(() => { checkNewEpisodes({ manual: false }); }, 1000 * 60 * 15);

const TIER_COLOR_PRESETS = [
  { hex: '#f87171', name: 'Коралл' },
  { hex: '#fb923c', name: 'Янтарь' },
  { hex: '#facc15', name: 'Золото' },
  { hex: '#4ade80', name: 'Лайм' },
  { hex: '#2dd4bf', name: 'Бирюза' },
  { hex: '#60a5fa', name: 'Небо' },
  { hex: '#818cf8', name: 'Индиго' },
  { hex: '#a78bfa', name: 'Аметист' },
  { hex: '#f472b6', name: 'Сакура' },
  { hex: '#94a3b8', name: 'Графит' },
];

function normalizeHexColor(val) {
  const raw = String(val || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) return `#${raw.split('').map(c => c + c).join('').toLowerCase()}`;
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  return '';
}

function hexToHsv(hex) {
  const norm = normalizeHexColor(hex) || '#818cf8';
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h, s, v) {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = n => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// --- Тир-лист (тайтлы из списка и персонажи) ---
const $tierlistWrap = document.getElementById('tierlist-wrap');
const tierState = {
  mode: 'titles', // 'titles' | 'characters'
  listSection: 'all',
  poolQueries: { titles: '', characters: '' },
  scope: 'section', // 'section' | 'all'
  cardSize: (localStorage.getItem('aninovinki_tl_size_v1') || 'md'),
  dragKey: null,
  dragRowId: null,
  charSearch: '',
  charResults: [],
  charSearching: false,
  syncingListChars: false,
  scannedTitleKeys: new Set(),
  showAddTier: false,
  newTierColor: '#818cf8',
  newTierName: '',
  showCustomColor: false,
  customHsv: { h: 234, s: 0.48, v: 0.97 },
  showNewList: false,
  showPoolPicker: false,
  showSourcePicker: false,
};
let tierCharCtrl = null;

function getTierSourceMap() {
  const tl = getTierList();
  if (tierState.mode === 'characters') {
    return new Map(Object.entries(tl.savedChars).filter(([key, character]) =>
      tierCharacterSection(character) === state.media && isCharSavedForTier(key, tl)));
  }
  return new Map(tierTitles(tl).filter(item => tierState.scope === 'all' || item.mediaType === state.media).map(item => [item.key, item]));
}

function matchesTierSection(item) {
  const section = tierState.listSection;
  if (section === 'all') return true;
  if (section === 'favorite') return Boolean(item.favorite);
  if (section.startsWith('custom:')) {
    const cl = getCustomListById(section.slice(7));
    return Boolean(cl && cl.items.includes(item.key));
  }
  return item.listStatus === section;
}

function tierSectionEntries() {
  return tierState.scope === 'all' ? Object.values(userList) : getSectionEntries(state.media);
}

function tierTitles(tl) {
  const titles = new Map([...tl.extraTitles, ...Object.values(userList)].map(item => [item.key, item]));
  const hidden = new Set(tl.hiddenTitles);
  const pool = new Set(tl.poolTitles);
  return [...titles.values()].filter(item => !hidden.has(item.key) && (tl.id === 'default' || pool.has(item.key)));
}

function tierCardHTML(item, currentTier) {
  const isChar = tierState.mode === 'characters';
  const title = isChar ? item.name : (item.titleRu || item.title);
  const img = isChar ? item.image : item.poster;
  return `
    <div class="tl-item" draggable="true" data-tl-key="${esc(item.key)}" data-tl-tier="${esc(currentTier)}" title="${esc(title)} (перетащите или дважды нажмите, чтобы открыть)">
      <button type="button" class="tl-item-del" ${isChar ? 'data-tl-del-char' : 'data-tl-del-title'}="${esc(item.key)}" aria-label="Убрать ${esc(title)} из тир-листа">×</button>
      <img src="${esc(img || '')}" alt="${esc(title)}" draggable="false" loading="lazy" decoding="async">
      <span class="tl-item-name">${esc(title)}</span>
      ${!isChar && isReadMedia(item.mediaType) ? `<small data-tier-chapters="${esc(item.key)}">${esc(readingChapterBadge(item))}</small>` : !isChar ? `<small class="tier-episodes" data-tier-episodes="${esc(item.key)}">${esc(animeEpisodeLabel(item))}</small>` : ''}
    </div>`;
}

async function syncCharsFromUserList() {
  if (tierState.syncingListChars) return;
  const tl = getTierList();
  const baseEntries = tierTitles(tl);
  const entries = baseEntries
    .filter(e => e?.mediaType === state.media && !tierState.scannedTitleKeys.has(e.key))
    .slice(0, 10);
  if (!entries.length) return;

  tierState.syncingListChars = true;
  if (state.view === 'mylist' && state.listTab === 'tierlist' && tierState.mode === 'characters') {
    renderTierListView();
  }
  try {
    for (let i = 0; i < entries.length; i += 3) {
      const batch = entries.slice(i, i + 3);
      await Promise.allSettled(batch.map(async ent => {
        tierState.scannedTitleKeys.add(ent.key);
        if (ent.source === 'manual') return;
        const src = ent.shikiId ? 'shiki' : (ent.source || 'shiki');
        const id = ent.shikiId || ent.malId || ent.id;
        if (!id) return;
        const det = ent.source === 'lib' ? await resolveLibCatalogDetail(ent)
          : await fetchAnimeDetail(src, id, undefined, { mediaType: ent.mediaType || 'anime' });
        if (!det) return;
        const chars = Array.isArray(det?.characters) ? det.characters : [];
        const mains = chars.filter(c => c.isMain);
        const picked = (mains.length ? mains : chars).slice(0, 4).map(c => ({
          key: `${c.source || det.source}:${c.id}`,
          id: String(c.id),
          source: c.source || det.source,
          name: c.name,
          image: c.image,
          mediaType: ent.mediaType || 'anime',
          fromTitle: {
            key: ent.key,
            source: det.source,
            id: String(det.id),
            mediaType: ent.mediaType || 'anime',
            title: ent.titleRu || ent.title || det?.title || '',
          },
        }));
        if (tierTitles(getTierList()).some(item => item.key === ent.key)) addCharsBatchForTier(picked);
      }));
    }
  } catch {} finally {
    tierState.syncingListChars = false;
    renderListSubtabs();
    if (state.view === 'mylist' && state.listTab === 'tierlist' && tierState.mode === 'characters') {
      renderTierListView();
    }
  }
}

function renderTierListView() {
  if (!$tierlistWrap) return;
  hideState();
  const tl = getTierList();
  const kind = tierState.mode;
  const sectionChars = Object.values(tl.savedChars).filter(character => tierCharacterSection(character) === state.media);
  if (kind === 'characters') {
    syncCharsFromUserList();
  }
  const included = getTierSourceMap();
  const itemMap = included;
  const sourceEntries = kind === 'titles' ? tierSectionEntries().filter(matchesTierSection) : [];
  const candidatesToAdd = sourceEntries.filter(item => !included.has(item.key));
  const sections = [
    { id: 'all', label: 'Все мои списки' },
    { id: 'favorite', label: 'Любимое' },
    ...LIST_STATUSES.map(s => ({ id: s.id, label: isReadMedia(state.media) ? s.readLabel : s.label })),
    ...getCustomLists().map(cl => ({ id: `custom:${cl.id}`, label: cl.name })),
  ];
  if (!sections.some(s => s.id === tierState.listSection)) tierState.listSection = 'all';
  const defs = tl.tierDefs[kind];
  const buckets = tl[kind];
  const placedSet = new Set();
  for (const t of defs) {
    for (const k of (buckets[t.id] || [])) {
      if (itemMap.has(k)) placedSet.add(k);
    }
  }
  const poolItems = [];
  for (const [k, v] of itemMap.entries()) {
    if (!placedSet.has(k)) poolItems.push(v);
  }

  const listsBarHtml = `
    <div class="tl-lists-bar">
      <div class="tl-lists-pills">
        ${(tl.allLists || []).map(l => `
          <div class="tl-list-chip ${l.id === tl.activeListId ? 'is-active' : ''}">
            <button type="button" class="tl-list-pick" data-tl-switch-list="${esc(l.id)}">${esc(l.name)}</button>
            ${(tl.allLists?.length || 1) > 1 ? `<button type="button" class="tl-list-del" data-tl-del-list="${esc(l.id)}" title="Удалить тир-лист" aria-label="Удалить тир-лист">×</button>` : ''}
          </div>
        `).join('')}
        <button type="button" class="mini-pill-btn ${tierState.showNewList ? 'is-active' : ''}" data-tl-toggle-new-list="1">+ Новый тир-лист</button>
      </div>
      ${tierState.showNewList ? `
        <div class="tl-add-tier-bar">
          <input type="text" class="tl-new-tier-name" id="tl-new-list-name" maxlength="40" placeholder="Название нового тир-листа (например: Топ исекаев)…">
          <button type="button" class="btn-primary" id="tl-create-list-btn">Создать тир-лист</button>
        </div>` : ''}
    </div>`;

  const toolbarHtml = listsBarHtml + `
    <div class="tl-toolbar">
      <div class="tl-mode-tabs" role="tablist" aria-label="Режим тир-листа">
        <button type="button" class="tl-mode-btn ${kind === 'titles' ? 'is-active' : ''}" data-tl-mode="titles">Тайтлы</button>
        <button type="button" class="tl-mode-btn ${kind === 'characters' ? 'is-active' : ''}" data-tl-mode="characters">Персонажи (${sectionChars.filter(character => isCharSavedForTier(character.key, tl)).length})</button>
      </div>
      <div class="tl-tools-right">
        ${tl.id !== 'default' && kind === 'characters' ? `
          <button type="button" class="mini-pill-btn ${tierState.showPoolPicker ? 'is-active' : ''}" data-tl-toggle-picker="1">
            Выбрать персонажей
          </button>` : ''}
        ${kind === 'titles' ? `
          <button type="button" class="mini-pill-btn ${tierState.scope === 'all' ? 'is-active' : ''}" data-tl-toggle-scope="1">
            ${tierState.scope === 'all' ? 'Показаны: все разделы' : 'Показан: текущий раздел'}
          </button>` : ''}
        <div class="tl-size-seg" role="group" aria-label="Размер карточек тир-листа">
          <button type="button" class="tl-size-btn ${tierState.cardSize === 'sm' ? 'is-active' : ''}" data-tl-size="sm">Мелкие</button>
          <button type="button" class="tl-size-btn ${tierState.cardSize === 'md' ? 'is-active' : ''}" data-tl-size="md">Средние</button>
          <button type="button" class="tl-size-btn ${tierState.cardSize === 'lg' ? 'is-active' : ''}" data-tl-size="lg">Крупные</button>
        </div>
        <button type="button" class="mini-pill-btn ${tierState.showAddTier ? 'is-active' : ''}" data-tl-toggle-add="1">+ Свой тир</button>
        <button type="button" class="mini-pill-btn" data-tl-reset="1">Сбросить тиры</button>
        <button type="button" class="mini-pill-btn tl-danger-btn" data-tl-clear-all="1"${itemMap.size ? '' : ' disabled'}>Убрать всё</button>
      </div>
    </div>
    ${kind === 'titles' ? `<div class="tl-section-controls">
      <label for="tl-list-section">Добавить из списка</label>
      <div class="select-wrap tl-section-select-wrap">
        <select id="tl-list-section">
          ${sections.map(s => `<option value="${esc(s.id)}"${s.id === tierState.listSection ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>
      </div>
      ${candidatesToAdd.length
        ? `<button type="button" class="mini-pill-btn tl-add-from-btn" data-tl-add-section>Добавить все (${candidatesToAdd.length})</button>`
        : sourceEntries.length
        ? `<span class="tl-section-done">Все (${sourceEntries.length}) уже в тир-листе</span>`
        : '<span class="tl-section-done">В выбранном списке пусто</span>'}
      ${sourceEntries.length ? `<button type="button" class="mini-pill-btn ${tierState.showSourcePicker ? 'is-active' : ''}" data-tl-toggle-source-picker="1">Выбрать по одному</button>` : ''}
    </div>` : ''}
    ${kind === 'titles' && tierState.showSourcePicker && sourceEntries.length ? `
      <div class="tl-picker-panel">
        <div class="tl-picker-panel-head">
          <span>Выберите тайтлы из «${esc(sections.find(s => s.id === tierState.listSection)?.label || 'списка')}» для добавления в «${esc(tl.name)}»</span>
        </div>
        <div class="tl-char-results">
          ${sourceEntries.map(c => {
            const name = c.titleRu || c.title;
            const picked = included.has(c.key);
            const cover = posterSources(c, c.source === 'lib');
            return `
              <button type="button" class="tl-char-pick ${picked ? 'is-added' : ''}" data-tl-pick-source="${esc(c.key)}">
                <img src="${esc(cover.src)}" alt="${esc(name)}" loading="lazy" data-image-fallback="poster">
                <span>${esc(name)}</span>
                <span class="tl-char-badge">${picked ? '✓' : '+'}</span>
              </button>`;
          }).join('')}
        </div>
      </div>` : ''}
    ${tl.id !== 'default' && kind === 'characters' && tierState.showPoolPicker ? (() => {
      const candidates = sectionChars;
      const allowed = new Set(tl.poolChars || []);
      return `
        <div class="tl-picker-panel">
          <div class="tl-picker-panel-head">
            <span>Выберите, какие персонажи будут в «${esc(tl.name)}»</span>
          </div>
          ${candidates.length ? `
            <div class="tl-char-results">
              ${candidates.map(c => {
                const name = c.name;
                const img = c.image;
                const picked = allowed.has(c.key);
                return `
                  <button type="button" class="tl-char-pick ${picked ? 'is-added' : ''}" data-tl-pick-pool="${esc(c.key)}">
                    <img src="${esc(img || '')}" alt="${esc(name)}" loading="lazy">
                    <span>${esc(name)}</span>
                    <span class="tl-char-badge">${picked ? '✓' : '+'}</span>
                  </button>`;
              }).join('')}
            </div>` : '<div class="tl-char-hint">Сначала добавьте элементы в основной список или найдите персонажей ниже.</div>'}
        </div>`;
    })() : ''}
    ${tierState.showAddTier ? (() => {
      const curColor = tierState.newTierColor || '#818cf8';
      const isPreset = TIER_COLOR_PRESETS.some(c => c.hex.toLowerCase() === curColor.toLowerCase());
      const hsv = tierState.customHsv || hexToHsv(curColor);
      return `
      <div class="tl-add-tier-card">
        <div class="tl-add-tier-top">
          <span class="tl-color-preview" id="tl-color-preview" style="background:${esc(curColor)};color:${tierTextColor(curColor)}">${esc(tierState.newTierName.trim() || 'S+')}</span>
          <input type="text" class="tl-new-tier-name" id="tl-new-tier-name" maxlength="24" value="${esc(tierState.newTierName)}" placeholder="Название тира (Шедевр, Топ-1)…">
          <button type="button" class="btn-primary tl-create-btn" id="tl-create-tier-btn">Создать</button>
        </div>
        <div class="tl-color-palette" role="radiogroup" aria-label="Цвет тира">
          ${TIER_COLOR_PRESETS.map(c => {
            const active = curColor.toLowerCase() === c.hex.toLowerCase();
            return `
              <button type="button" class="tl-swatch-btn ${active ? 'is-active' : ''}" data-tl-swatch="${c.hex}"
                role="radio" aria-checked="${active}" aria-label="${esc(c.name)}" title="${esc(c.name)}"
                style="--swatch:${c.hex};color:${tierTextColor(c.hex)}">
                ${active ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
              </button>`;
          }).join('')}
          <button type="button" class="tl-swatch-custom ${!isPreset || tierState.showCustomColor ? 'is-active' : ''}" id="tl-custom-color-btn"
            aria-expanded="${tierState.showCustomColor}" aria-controls="tl-custom-picker" title="Настроить свой цвет">
            <span class="tl-swatch-custom-inner" style="${!isPreset ? `background:${esc(curColor)};color:${tierTextColor(curColor)}` : ''}">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>
            </span>
          </button>
        </div>
        <div class="tl-custom-picker" id="tl-custom-picker" ${tierState.showCustomColor ? '' : 'hidden'}>
          <div class="tl-cp-sv" id="tl-cp-sv" style="background:hsl(${Math.round(hsv.h)}, 100%, 50%)" role="slider" tabindex="0" aria-label="Насыщенность и яркость">
            <div class="tl-cp-sv-white"></div>
            <div class="tl-cp-sv-black"></div>
            <span class="tl-cp-thumb" id="tl-cp-sv-thumb" style="left:${(hsv.s * 100).toFixed(2)}%;top:${((1 - hsv.v) * 100).toFixed(2)}%;background:${esc(curColor)}"></span>
          </div>
          <div class="tl-cp-hue" id="tl-cp-hue" role="slider" tabindex="0" aria-label="Оттенок" aria-valuemin="0" aria-valuemax="360" aria-valuenow="${Math.round(hsv.h)}">
            <span class="tl-cp-hue-thumb" id="tl-cp-hue-thumb" style="left:${((hsv.h / 360) * 100).toFixed(2)}%;background:hsl(${Math.round(hsv.h)}, 100%, 50%)"></span>
          </div>
          <div class="tl-cp-foot">
            <span class="tl-cp-dot" id="tl-cp-dot" style="background:${esc(curColor)}"></span>
            <label class="tl-cp-hex-wrap">
              <span>HEX</span>
              <input type="text" class="tl-cp-hex" id="tl-custom-hex" maxlength="7" value="${esc(curColor.toUpperCase())}" spellcheck="false" autocomplete="off" aria-label="HEX-код цвета">
            </label>
            <button type="button" class="mini-pill-btn" id="tl-cp-done">Готово</button>
          </div>
        </div>
      </div>`;
    })() : ''}
    ${kind === 'titles' ? `<div class="tl-title-search"><input id="tl-title-query" type="search" class="tl-char-input" aria-label="Название тайтла" placeholder="Найти и добавить тайтл из каталога…" autocomplete="off"><div id="tl-title-results" class="tl-title-results" aria-live="polite"></div></div>` : ''}
    ${kind === 'characters' ? `
      <div class="tl-char-finder">
        <input type="search" class="tl-char-input" id="tl-char-search" value="${esc(tierState.charSearch)}" placeholder="Найти и добавить персонажа…" aria-label="Найти и добавить персонажа">
      </div>
      ${tierState.syncingListChars ? '<div class="tl-char-hint">Подгружаем персонажей из ваших тайтлов…</div>' : ''}
      ${tierState.charSearching ? '<div class="tl-char-hint">Ищем персонажей…</div>' : ''}
      ${tierState.charResults.length ? `
        <div class="tl-char-results">
          ${tierState.charResults.map(c => {
            const added = isCharSavedForTier(tierCharacterKey({ ...c, mediaType: state.media }), tl);
            return `
              <button type="button" class="tl-char-pick ${added ? 'is-added' : ''}" data-tl-add-char="${esc(c.key)}">
                <img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy">
                <span>${esc(c.name)}</span>
                <span class="tl-char-badge">${added ? '✓' : '+'}</span>
              </button>`;
          }).join('')}
        </div>` : ''}` : ''}`;

  const rowsHtml = `
    <div class="tl-board">
      ${defs.map((t, idx) => {
        const keys = (buckets[t.id] || []).filter(k => itemMap.has(k));
        return `
          <div class="tl-row" data-tl-drop="${esc(t.id)}" data-tl-row-id="${esc(t.id)}">
            <div class="tl-label" draggable="${defs.length > 1 ? 'true' : 'false'}" data-tl-row-drag="${esc(t.id)}" style="background:${esc(t.color)};color:${tierTextColor(t.color)}" title="${defs.length > 1 ? 'Перетащите тир или нажмите ↑ ↓, чтобы поменять порядок' : esc(t.label)}">
              ${defs.length > 1 ? `
                <div class="tl-label-moves">
                  <button type="button" class="tl-label-move" data-tl-move-tier="${esc(t.id)}" data-tl-move-dir="-1" aria-label="Поднять тир выше" title="Поднять тир выше"${idx === 0 ? ' disabled' : ''}>↑</button>
                  <button type="button" class="tl-label-move" data-tl-move-tier="${esc(t.id)}" data-tl-move-dir="1" aria-label="Опустить тир ниже" title="Опустить тир ниже"${idx === defs.length - 1 ? ' disabled' : ''}>↓</button>
                </div>` : ''}
              <span class="tl-label-text">${esc(t.label)}</span>
              ${defs.length > 1 ? `<button type="button" class="tl-label-del" data-tl-del-tier="${esc(t.id)}" aria-label="Удалить тир" title="Удалить тир">×</button>` : ''}
            </div>
            <div class="tl-cells" data-tl-drop="${esc(t.id)}">
              ${keys.map(k => tierCardHTML(itemMap.get(k), t.id)).join('')}
            </div>
          </div>`;
      }).join('')}
    </div>`;

  const emptyHint = itemMap.size === 0
    ? (kind === 'characters'
      ? '<p class="tl-empty">Пока нет добавленных персонажей. Добавьте тайтлы в список — их герои появятся здесь автоматически, или найдите персонажа через поиск выше.</p>'
      : '<p class="tl-empty">Найдите первый тайтл через поиск над тирами или добавьте из своего списка выше.</p>')
    : (poolItems.length === 0 ? '<p class="tl-empty">Все элементы распределены по тирам!</p>' : '');

  const poolHtml = `
    <div class="tl-pool-wrap" data-tl-drop="">
      <div class="tl-pool-head">
        <span data-pool-count aria-live="polite">Не распределены (${poolItems.length})</span>
        <div class="tl-pool-head-actions">
          <span class="tl-pool-tip">Перетащите карточку в нужный ряд</span>
          ${poolItems.length ? `<button type="button" class="mini-pill-btn tl-danger-btn" data-tl-clear-pool="1">Убрать нераспределённые (${poolItems.length})</button>` : ''}
        </div>
      </div>
      <input type="search" class="tl-char-input tl-pool-query" aria-label="Поиск среди нераспределённых карточек" placeholder="${kind === 'characters' ? 'Найти персонажа по имени' : 'Найти тайтл по названию'}" value="${esc(tierState.poolQueries[kind])}" autocomplete="off">
      <div class="tl-pool" data-tl-drop="">
        ${poolItems.map(it => tierCardHTML(it, '')).join('')}
        ${emptyHint}
        <p class="tl-empty" data-pool-no-match hidden>По этому запросу ничего не найдено.</p>
      </div>
    </div>`;

  $tierlistWrap.className = `tierlist-wrap tl-size-${tierState.cardSize || 'md'}`;
  $tierlistWrap.innerHTML = toolbarHtml + rowsHtml + poolHtml;
  const poolInput = $tierlistWrap.querySelector('.tl-pool-query');
  const poolCards = $tierlistWrap.querySelectorAll('.tl-pool [data-tl-key]');
  function filterPool() {
    tierState.poolQueries[kind] = poolInput.value;
    const query = poolInput.value.trim();
    let shown = 0;
    for (const card of poolCards) {
      const item = itemMap.get(card.dataset.tlKey);
      const names = kind === 'characters' ? { title: item.name, origTitle: item.origName } : item;
      card.hidden = Boolean(query && fuzzyTitleScore(names, query) < 120);
      if (!card.hidden) shown++;
    }
    $tierlistWrap.querySelector('[data-pool-count]').textContent = query
      ? `Не распределены (${shown} из ${poolCards.length})`
      : `Не распределены (${poolCards.length})`;
    $tierlistWrap.querySelector('[data-pool-no-match]').hidden = !poolCards.length || shown > 0;
  }
  poolInput.addEventListener('input', filterPool);
  if (poolInput.value) filterPool();
  $tierlistWrap.querySelectorAll('[data-tier-chapters], [data-tier-episodes]').forEach(label => observeTierProgress(label, itemMap.get(label.dataset.tierChapters || label.dataset.tierEpisodes)));
}

async function runTierCharSearch() {
  const inp = document.getElementById('tl-char-search');
  const q = (inp ? inp.value : tierState.charSearch).trim();
  const hadFocus = document.activeElement?.id === 'tl-char-search';
  const selPos = hadFocus ? inp.selectionStart : null;
  tierState.charSearch = q;
  tierCharCtrl?.abort();
  tierCharCtrl = null;
  if (!q) {
    tierState.charResults = [];
    tierState.charSearching = false;
    renderTierListView();
    if (hadFocus) {
      const n = document.getElementById('tl-char-search');
      n?.focus();
      if (n && selPos !== null) try { n.setSelectionRange(selPos, selPos); } catch {}
    }
    return;
  }
  const controller = new AbortController();
  tierCharCtrl = controller;
  tierState.charSearching = true;
  try {
    const results = await searchCharactersShiki(q, controller.signal);
    if (tierCharCtrl === controller) tierState.charResults = results;
  } catch (err) {
    if (err?.name === 'AbortError') return;
    showToast('Не удалось найти персонажей');
  } finally {
    if (tierCharCtrl !== controller) return;
    tierState.charSearching = false;
    if (state.view === 'mylist' && state.listTab === 'tierlist') {
      const fNow = document.activeElement?.id === 'tl-char-search';
      const pNow = fNow ? document.getElementById('tl-char-search')?.selectionStart : null;
      renderTierListView();
      if (fNow) {
        const n = document.getElementById('tl-char-search');
        n?.focus();
        if (n && pNow !== null) try { n.setSelectionRange(pNow, pNow); } catch {}
      }
    }
  }
}

let tierTitleTimer;
let tierTitleController;
$tierlistWrap?.addEventListener('input', event => {
  const input = event.target;
  if (input.id !== 'tl-title-query') return;
  clearTimeout(tierTitleTimer);
  tierTitleController?.abort();
  const results = document.getElementById('tl-title-results');
  results.replaceChildren();
  const query = input.value.trim();
  if (!query) return;
  const controller = new AbortController();
  tierTitleController = controller;
  tierTitleTimer = setTimeout(async () => {
    if (!input.isConnected) return;
    results.textContent = 'Поиск…';
    try {
      const source = /[а-яё]/i.test(query) ? 'shiki' : 'anilist';
      const { items } = await fetchCatalogPage({ media: state.media, source, view: 'top', page: 1, search: query, sort: 'default' }, controller.signal);
      if (!input.isConnected || controller.signal.aborted) return;
      const included = getTierSourceMap();
      results.textContent = items.length ? '' : 'Ничего не найдено';
      for (const item of items.slice(0, 12)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tl-title-result';
        button.disabled = included.has(item.key);
        const title = item.titleRu || item.title;
        const alt = [item.titleEn, item.origTitle].find(name => name && name !== title);
        button.title = [title, alt].filter(Boolean).join('\n');
        const cover = posterSources(item);
        button.innerHTML = `<img src="${esc(cover.src)}" alt="" loading="lazy" data-image-fallback="poster">
          <span class="tl-result-text"><strong>${esc(title)}</strong>${alt ? `<small>${esc(alt)}</small>` : ''}${isReadMedia(item.mediaType) ? `<small data-tier-chapters="${esc(item.key)}">${esc(readingChapterBadge(item))}</small>` : `<small data-tier-episodes="${esc(item.key)}">${esc(animeEpisodeLabel(item))}</small>`}</span>
          <span aria-hidden="true">${button.disabled ? '✓' : '+'}</span>`;
        button.setAttribute('aria-label', (button.disabled ? 'Уже в тир-листе — ' : 'Добавить — ') + title);
        button.onclick = () => {
          changeTierTitle(item, true);
          const search = input.closest('.tl-title-search');
          renderTierListView();
          $tierlistWrap.querySelector('.tl-title-search').replaceWith(search);
          button.disabled = true;
          button.lastElementChild.textContent = '✓';
          button.setAttribute('aria-label', 'Уже в тир-листе — ' + title);
          input.focus({ preventScroll: true });
        };
        results.append(button);
        observeTierProgress(button.querySelector('[data-tier-chapters], [data-tier-episodes]'), item);
      }
    } catch {
      if (input.isConnected && !controller.signal.aborted) results.textContent = 'Не удалось загрузить результаты';
    }
  }, 280);
});

$tierlistWrap?.addEventListener('change', event => {
  if (event.target.id !== 'tl-list-section') return;
  tierState.listSection = event.target.value;
  renderTierListView();
  document.getElementById('tl-list-section')?.focus();
});

$tierlistWrap?.addEventListener('click', e => {
  const removeTitle = e.target.closest('[data-tl-del-title]');
  if (removeTitle) {
    const item = getTierSourceMap().get(removeTitle.dataset.tlDelTitle);
    if (item) changeTierTitle(item, false);
    renderTierListView();
    renderListSubtabs();
    return;
  }
  const sizeBtn = e.target.closest('[data-tl-size]');
  if (sizeBtn) {
    const sz = ['sm', 'md', 'lg'].includes(sizeBtn.dataset.tlSize) ? sizeBtn.dataset.tlSize : 'md';
    tierState.cardSize = sz;
    try { localStorage.setItem('aninovinki_tl_size_v1', sz); } catch {}
    renderTierListView();
    return;
  }
  const modeBtn = e.target.closest('[data-tl-mode]');
  if (modeBtn) {
    tierState.mode = modeBtn.dataset.tlMode === 'characters' ? 'characters' : 'titles';
    renderTierListView();
    return;
  }
  if (e.target.closest('[data-tl-add-section]')) {
    const tl = getTierList();
    const candidates = tierSectionEntries().filter(matchesTierSection);
    const keys = new Set(candidates.map(item => item.key));
    tl.hiddenTitles = tl.hiddenTitles.filter(key => !keys.has(key));
    tl.poolTitles = [...new Set([...tl.poolTitles, ...keys])];
    saveTierList(tl);
    renderListSubtabs();
    renderTierListView();
    if (candidates.length) showToast(`Добавлено в тир-лист: ${candidates.length}`);
    return;
  }
  if (e.target.closest('[data-tl-toggle-source-picker]')) {
    tierState.showSourcePicker = !tierState.showSourcePicker;
    renderTierListView();
    return;
  }
  const pickSourceBtn = e.target.closest('[data-tl-pick-source]');
  if (pickSourceBtn) {
    const key = pickSourceBtn.dataset.tlPickSource;
    const item = userList[key];
    if (item) {
      const includedNow = getTierSourceMap().has(key);
      changeTierTitle(item, !includedNow);
      renderListSubtabs();
      renderTierListView();
    }
    return;
  }
  const moveTierBtn = e.target.closest('[data-tl-move-tier]');
  if (moveTierBtn) {
    const tid = moveTierBtn.dataset.tlMoveTier;
    const dir = Number(moveTierBtn.dataset.tlMoveDir) || 0;
    const defs = getTierList().tierDefs[tierState.mode] || [];
    const idx = defs.findIndex(t => t.id === tid);
    if (idx >= 0 && dir) {
      moveTierRow(tierState.mode, tid, idx + dir);
      renderTierListView();
    }
    return;
  }
  if (e.target.closest('[data-tl-toggle-scope]')) {
    tierState.scope = tierState.scope === 'all' ? 'section' : 'all';
    renderTierListView();
    return;
  }
  if (e.target.closest('[data-tl-toggle-new-list]')) {
    tierState.showNewList = !tierState.showNewList;
    renderTierListView();
    if (tierState.showNewList) document.getElementById('tl-new-list-name')?.focus();
    return;
  }
  if (e.target.closest('#tl-create-list-btn')) {
    const nameEl = document.getElementById('tl-new-list-name');
    const name = (nameEl?.value || '').trim();
    if (!name) {
      showToast('Введите название тир-листа');
      nameEl?.focus();
      return;
    }
    createNewTierList(name);
    tierState.showNewList = false;
    tierState.showPoolPicker = true;
    renderListSubtabs();
    renderTierListView();
    showToast(`Создан тир-лист «${name}» — выберите нужные элементы`);
    return;
  }
  const switchListBtn = e.target.closest('[data-tl-switch-list]');
  if (switchListBtn) {
    switchTierList(switchListBtn.dataset.tlSwitchList);
    tierState.showPoolPicker = false;
    renderListSubtabs();
    renderTierListView();
    return;
  }
  const delListBtn = e.target.closest('[data-tl-del-list]');
  if (delListBtn) {
    const delId = delListBtn.dataset.tlDelList;
    const tlCur = getTierList();
    const targetList = (tlCur.allLists || []).find(l => l.id === delId);
    const lName = targetList?.name || 'этот тир-лист';
    openConfirmDialog({
      steps: [
        {
          badge: 'Шаг 1 из 2',
          title: `Удалить тир-лист «${lName}»?`,
          desc: `Вы собираетесь удалить тир-лист «${lName}». Нажмите «Продолжить» для второго подтверждения.`,
          okLabel: 'Продолжить',
        },
        {
          badge: 'Шаг 2 из 2',
          title: 'Подтвердите удаление',
          desc: `Тир-лист «${lName}» и расстановка карточек в нём будут удалены без возможности восстановления.`,
          okLabel: 'Да, удалить',
        },
      ],
      onConfirm: () => {
        deleteCustomTierList(delId);
        tierState.showPoolPicker = false;
        renderListSubtabs();
        renderTierListView();
        showToast(`Тир-лист «${lName}» удалён`);
      },
    });
    return;
  }
  if (e.target.closest('[data-tl-toggle-picker]')) {
    tierState.showPoolPicker = !tierState.showPoolPicker;
    renderTierListView();
    return;
  }
  const pickPoolBtn = e.target.closest('[data-tl-pick-pool]');
  if (pickPoolBtn) {
    const key = pickPoolBtn.dataset.tlPickPool;
    if (tierState.mode === 'titles' && userList[key]) changeTierTitle(userList[key], !getTierList().poolTitles.includes(key));
    else toggleTierListPoolItem(tierState.mode, key);
    renderListSubtabs();
    renderTierListView();
    return;
  }
  const swatchBtn = e.target.closest('[data-tl-swatch]');
  if (swatchBtn) {
    const hex = swatchBtn.dataset.tlSwatch;
    tierState.newTierColor = hex;
    tierState.customHsv = hexToHsv(hex);
    syncTierColorPickerUI(hex, true);
    return;
  }
  if (e.target.closest('#tl-custom-color-btn')) {
    tierState.showCustomColor = !tierState.showCustomColor;
    const picker = document.getElementById('tl-custom-picker');
    const btn = document.getElementById('tl-custom-color-btn');
    if (picker) picker.hidden = !tierState.showCustomColor;
    if (btn) btn.setAttribute('aria-expanded', String(tierState.showCustomColor));
    syncTierColorPickerUI(tierState.newTierColor || '#818cf8', true);
    return;
  }
  if (e.target.closest('#tl-cp-done')) {
    tierState.showCustomColor = false;
    const picker = document.getElementById('tl-custom-picker');
    const btn = document.getElementById('tl-custom-color-btn');
    if (picker) picker.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
    syncTierColorPickerUI(tierState.newTierColor || '#818cf8', true);
    return;
  }
  if (e.target.closest('[data-tl-toggle-add]')) {
    tierState.showAddTier = !tierState.showAddTier;
    renderTierListView();
    if (tierState.showAddTier) document.getElementById('tl-new-tier-name')?.focus();
    return;
  }
  if (e.target.closest('#tl-create-tier-btn')) {
    const nameEl = document.getElementById('tl-new-tier-name');
    const label = (nameEl?.value || '').trim();
    if (!label) {
      showToast('Введите название тира');
      nameEl?.focus();
      return;
    }
    const chosenColor = tierState.newTierColor || '#818cf8';
    addCustomTier(tierState.mode, label, chosenColor);
    tierState.newTierName = '';
    tierState.showCustomColor = false;
    tierState.showAddTier = false;
    renderListSubtabs();
    renderTierListView();
    showToast(`Тир «${label}» добавлен!`);
    return;
  }
  const delTierBtn = e.target.closest('[data-tl-del-tier]');
  if (delTierBtn) {
    removeCustomTier(tierState.mode, delTierBtn.dataset.tlDelTier);
    renderListSubtabs();
    renderTierListView();
    showToast('Тир удалён, карточки возвращены в пул');
    return;
  }
  if (e.target.closest('[data-tl-reset]')) {
    resetTierList(tierState.mode, state.media);
    renderListSubtabs();
    renderTierListView();
    showToast('Тир-лист очищен');
    return;
  }
  if (e.target.closest('[data-tl-clear-all]')) {
    const keys = [...getTierSourceMap().keys()];
    if (!keys.length) return;
    openConfirmDialog({
      steps: [{
        badge: 'Тир-лист',
        title: 'Убрать все карточки из тир-листа?',
        desc: `Будут убраны все ${keys.length} карточек из рядов и пула текущего тир-листа. Ваши «Мои списки» останутся нетронутыми — вы сможете добавить нужные тайтлы обратно в любой момент.`,
        okLabel: 'Да, убрать всё',
      }],
      onConfirm: () => {
        clearAllTierItems(tierState.mode, keys);
        renderListSubtabs();
        renderTierListView();
        showToast('Все карточки убраны из тир-листа');
      },
    });
    return;
  }
  if (e.target.closest('[data-tl-clear-pool]')) {
    const tl = getTierList();
    const kind = tierState.mode;
    const itemMap = getTierSourceMap();
    const placedSet = new Set();
    for (const t of tl.tierDefs[kind]) {
      for (const k of (tl[kind][t.id] || [])) {
        if (itemMap.has(k)) placedSet.add(k);
      }
    }
    const poolKeys = [...itemMap.keys()].filter(k => !placedSet.has(k));
    if (!poolKeys.length) return;
    openConfirmDialog({
      steps: [{
        badge: 'Тир-лист',
        title: 'Убрать нераспределённые?',
        desc: `Убрать ${poolKeys.length} карточек из «Не распределены»? Уже расставленные по тирам карточки останутся на месте.`,
        okLabel: 'Да, убрать',
      }],
      onConfirm: () => {
        clearAllTierItems(kind, poolKeys);
        renderListSubtabs();
        renderTierListView();
        showToast('Нераспределённые карточки убраны');
      },
    });
    return;
  }
  const addCharBtn = e.target.closest('[data-tl-add-char]');
  if (addCharBtn) {
    const ch = tierState.charResults.find(c => c.key === addCharBtn.dataset.tlAddChar);
    if (ch) {
      const res = toggleCharForTier({ ...ch, mediaType: state.media });
      renderListSubtabs();
      renderTierListView();
      showToast(res.saved ? `${ch.name} добавлен в пул` : `${ch.name} убран из тир-листа`);
    }
    return;
  }
  const delCharBtn = e.target.closest('[data-tl-del-char]');
  if (delCharBtn && tierState.mode === 'characters') {
    e.stopPropagation();
    const ch = getTierSourceMap().get(delCharBtn.dataset.tlDelChar);
    if (ch) toggleCharForTier(ch);
    renderListSubtabs();
    renderTierListView();
  }
});

$tierlistWrap?.addEventListener('dblclick', e => {
  if (e.target.closest('[data-tl-del-char]')) return;
  const itemEl = e.target.closest('[data-tl-key]');
  if (!itemEl) return;
  const it = getTierSourceMap().get(itemEl.dataset.tlKey);
  if (!it) return;
  if (tierState.mode === 'characters') {
    openCharacterModal(it.source || 'shiki', it.id, it);
  } else {
    const local = it.source === 'lib' || it.source === 'manual';
    openModal(it.source || 'shiki', local ? it.key : it.id, true, { mediaType: it.mediaType || 'anime', localCard: local ? it : null });
  }
});

$tierlistWrap?.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target?.id === 'tl-char-search') {
    e.preventDefault();
    runTierCharSearch();
  } else if (e.key === 'Enter' && e.target?.id === 'tl-new-tier-name') {
    e.preventDefault();
    document.getElementById('tl-create-tier-btn')?.click();
  } else if (e.key === 'Enter' && e.target?.id === 'tl-new-list-name') {
    e.preventDefault();
    document.getElementById('tl-create-list-btn')?.click();
  }
});

const TIER_SWATCH_CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

function syncTierColorPickerUI(hex, syncHexInput = true) {
  const preview = document.getElementById('tl-color-preview');
  const textCol = tierTextColor(hex);
  if (preview) {
    preview.style.background = hex;
    preview.style.color = textCol;
  }
  let matchedPreset = false;
  $tierlistWrap?.querySelectorAll('[data-tl-swatch]').forEach(btn => {
    const active = btn.dataset.tlSwatch.toLowerCase() === hex.toLowerCase();
    if (active) matchedPreset = true;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.innerHTML = active ? TIER_SWATCH_CHECK_SVG : '';
  });
  const customBtn = document.getElementById('tl-custom-color-btn');
  const customInner = customBtn?.querySelector('.tl-swatch-custom-inner');
  if (customBtn && customInner) {
    customBtn.classList.toggle('is-active', !matchedPreset || tierState.showCustomColor);
    customInner.style.background = matchedPreset ? '' : hex;
    customInner.style.color = matchedPreset ? '' : textCol;
  }
  const hsv = tierState.customHsv || hexToHsv(hex);
  const hueCss = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;
  const svEl = document.getElementById('tl-cp-sv');
  const svThumb = document.getElementById('tl-cp-sv-thumb');
  const hueEl = document.getElementById('tl-cp-hue');
  const hueThumb = document.getElementById('tl-cp-hue-thumb');
  const dotEl = document.getElementById('tl-cp-dot');
  const hexEl = document.getElementById('tl-custom-hex');
  if (svEl) svEl.style.background = hueCss;
  if (svThumb) {
    svThumb.style.left = `${(hsv.s * 100).toFixed(2)}%`;
    svThumb.style.top = `${((1 - hsv.v) * 100).toFixed(2)}%`;
    svThumb.style.background = hex;
  }
  if (hueEl) hueEl.setAttribute('aria-valuenow', String(Math.round(hsv.h)));
  if (hueThumb) {
    hueThumb.style.left = `${((hsv.h / 360) * 100).toFixed(2)}%`;
    hueThumb.style.background = hueCss;
  }
  if (dotEl) dotEl.style.background = hex;
  if (syncHexInput && hexEl && document.activeElement !== hexEl) {
    hexEl.value = hex.toUpperCase();
  }
}

let cpDragMode = null;
function updateCustomColorFromPointer(e, mode) {
  const target = document.getElementById(mode === 'sv' ? 'tl-cp-sv' : 'tl-cp-hue');
  if (!target) return;
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  const cur = tierState.customHsv || hexToHsv(tierState.newTierColor);
  tierState.customHsv = mode === 'sv'
    ? { h: cur.h, s: rx, v: 1 - ry }
    : { h: rx * 360, s: cur.s, v: cur.v };
  const hex = hsvToHex(tierState.customHsv.h, tierState.customHsv.s, tierState.customHsv.v);
  tierState.newTierColor = hex;
  syncTierColorPickerUI(hex, true);
}

$tierlistWrap?.addEventListener('pointerdown', e => {
  const sv = e.target.closest('#tl-cp-sv');
  const hue = e.target.closest('#tl-cp-hue');
  if (!sv && !hue) return;
  e.preventDefault();
  cpDragMode = sv ? 'sv' : 'hue';
  const el = sv || hue;
  try { el.setPointerCapture(e.pointerId); } catch {}
  updateCustomColorFromPointer(e, cpDragMode);
});
$tierlistWrap?.addEventListener('pointermove', e => {
  if (!cpDragMode) return;
  updateCustomColorFromPointer(e, cpDragMode);
});
$tierlistWrap?.addEventListener('pointerup', () => { cpDragMode = null; });
$tierlistWrap?.addEventListener('pointercancel', () => { cpDragMode = null; });

let tierCharDebounce = null;
$tierlistWrap?.addEventListener('input', e => {
  if (e.target?.id === 'tl-custom-hex') {
    const hex = normalizeHexColor(e.target.value);
    if (hex) {
      tierState.newTierColor = hex;
      tierState.customHsv = hexToHsv(hex);
      syncTierColorPickerUI(hex, false);
    }
    return;
  }
  if (e.target?.id === 'tl-new-tier-name') {
    tierState.newTierName = e.target.value;
    const preview = document.getElementById('tl-color-preview');
    if (preview) preview.textContent = e.target.value.trim() || 'S+';
    return;
  }
  if (e.target?.id !== 'tl-char-search') return;
  tierCharCtrl?.abort();
  clearTimeout(tierCharDebounce);
  tierCharDebounce = setTimeout(() => runTierCharSearch(), 340);
});

$tierlistWrap?.addEventListener('mousedown', e => {
  if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
  try {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) sel.removeAllRanges();
  } catch {}
});

$tierlistWrap?.addEventListener('dragstart', e => {
  const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
  if (targetEl?.closest('input, textarea, select')) return;
  if (targetEl?.closest('button')) {
    e.preventDefault();
    return;
  }
  const itemEl = targetEl?.closest('[data-tl-key]');
  if (itemEl) {
    try { window.getSelection()?.removeAllRanges(); } catch {}
    tierState.dragRowId = null;
    tierState.dragKey = itemEl.dataset.tlKey;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', tierState.dragKey);
      const rect = itemEl.getBoundingClientRect();
      if (typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(itemEl, Math.round(rect.width / 2), Math.round(rect.height / 2));
      }
    }
    requestAnimationFrame(() => {
      if (tierState.dragKey === itemEl.dataset.tlKey) itemEl.classList.add('is-dragging');
    });
    return;
  }
  const rowLabel = targetEl?.closest('[data-tl-row-drag]');
  if (rowLabel) {
    try { window.getSelection()?.removeAllRanges(); } catch {}
    tierState.dragKey = null;
    tierState.dragRowId = rowLabel.dataset.tlRowDrag;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', tierState.dragRowId);
      const rect = rowLabel.getBoundingClientRect();
      if (typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(rowLabel, Math.round(rect.width / 2), Math.round(rect.height / 2));
      }
    }
    requestAnimationFrame(() => {
      if (tierState.dragRowId === rowLabel.dataset.tlRowDrag) {
        rowLabel.closest('.tl-row')?.classList.add('is-row-dragging');
      }
    });
    return;
  }
  e.preventDefault();
});

$tierlistWrap?.addEventListener('dragend', e => {
  const itemEl = e.target.closest('[data-tl-key]');
  itemEl?.classList.remove('is-dragging');
  $tierlistWrap.querySelectorAll('.is-drop-over, .is-row-dragging, .is-row-drop-above, .is-row-drop-below')
    .forEach(el => el.classList.remove('is-drop-over', 'is-row-dragging', 'is-row-drop-above', 'is-row-drop-below'));
  tierState.dragKey = null;
  tierState.dragRowId = null;
});

$tierlistWrap?.addEventListener('dragover', e => {
  if (tierState.dragRowId) {
    const row = e.target.closest('.tl-row[data-tl-row-id]');
    if (!row || row.dataset.tlRowId === tierState.dragRowId) return;
    e.preventDefault();
    $tierlistWrap.querySelectorAll('.is-row-drop-above, .is-row-drop-below').forEach(el => {
      if (el !== row) el.classList.remove('is-row-drop-above', 'is-row-drop-below');
    });
    const rect = row.getBoundingClientRect();
    const isAfter = e.clientY >= rect.top + rect.height / 2;
    row.classList.toggle('is-row-drop-above', !isAfter);
    row.classList.toggle('is-row-drop-below', isAfter);
    return;
  }
  if (!tierState.dragKey) return;
  const zone = e.target.closest('[data-tl-drop]');
  if (!zone) return;
  e.preventDefault();
  $tierlistWrap.querySelectorAll('.is-drop-over').forEach(el => { if (el !== zone) el.classList.remove('is-drop-over'); });
  zone.classList.add('is-drop-over');
});

$tierlistWrap?.addEventListener('drop', e => {
  if (tierState.dragRowId) {
    const row = e.target.closest('.tl-row[data-tl-row-id]');
    const dragId = tierState.dragRowId;
    tierState.dragRowId = null;
    $tierlistWrap.querySelectorAll('.is-row-dragging, .is-row-drop-above, .is-row-drop-below')
      .forEach(el => el.classList.remove('is-row-dragging', 'is-row-drop-above', 'is-row-drop-below'));
    if (!row || row.dataset.tlRowId === dragId) return;
    e.preventDefault();
    const defs = getTierList().tierDefs[tierState.mode] || [];
    const fromIdx = defs.findIndex(t => t.id === dragId);
    const overIdx = defs.findIndex(t => t.id === row.dataset.tlRowId);
    if (fromIdx < 0 || overIdx < 0) return;
    const rect = row.getBoundingClientRect();
    const isAfter = e.clientY >= rect.top + rect.height / 2;
    let targetIdx = overIdx + (isAfter ? 1 : 0);
    if (fromIdx < targetIdx) targetIdx -= 1;
    moveTierRow(tierState.mode, dragId, targetIdx);
    renderTierListView();
    return;
  }
  if (!tierState.dragKey) return;
  const zone = e.target.closest('[data-tl-drop]');
  if (!zone) return;
  e.preventDefault();
  const targetTier = zone.dataset.tlDrop || '';
  const beforeEl = e.target.closest('[data-tl-key]');
  const beforeKey = beforeEl && beforeEl.dataset.tlKey !== tierState.dragKey ? beforeEl.dataset.tlKey : null;
  setTierPlacement(tierState.mode, tierState.dragKey, targetTier, beforeKey);
  tierState.dragKey = null;
  renderListSubtabs();
  renderTierListView();
});

// --- Колесо фортуны для случайного выбора тайтла ---
const $wheelBtn = document.getElementById('wheel-btn');
const $wheelModal = document.getElementById('wheel-modal');
const $wheelClose = document.getElementById('wheel-close');
const $wheelCanvas = document.getElementById('wheel-canvas');
const $wheelSpinBtn = document.getElementById('wheel-spin-btn');
const $wheelWinner = document.getElementById('wheel-winner');
const $wheelClearBtn = document.getElementById('wheel-clear-btn');
const $wheelSearchInput = document.getElementById('wheel-search-input');
const $wheelSearchResults = document.getElementById('wheel-search-results');
const $wheelTabItems = document.getElementById('wheel-tab-items');
const $wheelTabHistory = document.getElementById('wheel-tab-history');
const $wheelHistClearBtn = document.getElementById('wheel-hist-clear-btn');
const $wheelToggleSide = document.getElementById('wheel-toggle-side');
const $wheelItemsList = document.getElementById('wheel-items-list');

const $wheelLiveReadout = document.getElementById('wheel-live-readout');
const $wheelDuration = document.getElementById('wheel-duration');

const WHEEL_PALETTE = [
  '#22c55e', '#eab308', '#ef4444', '#3b82f6',
  '#a855f7', '#14b8a6', '#f97316', '#ec4899',
];
const WHEEL_SPACE_PALETTE = [
  '#1e1b4b', '#312e81', '#1e3a8a', '#3b0764',
  '#172554', '#4c1d95', '#0f172a', '#2e1065',
];
const wheelImgCache = new Map();
const wheelState = {
  items: getWheelItems(),
  history: getWheelHistory(),
  angle: 0,
  spinning: false,
  searchResults: [],
  mode: 'normal', // 'normal' | 'elimination'
  style: 'covers', // 'covers' | 'classic' | 'space'
  sideTab: 'items', // 'items' | 'history'
  sideHidden: false,
};

function getWheelPosterImg(url) {
  if (!url) return null;
  const cached = wheelImgCache.get(url);
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { if ($wheelModal && !$wheelModal.hidden) drawWheel(); };
  img.src = url;
  wheelImgCache.set(url, img);
  return null;
}

function getPointedWheelItem() {
  const items = wheelState.items;
  if (!items.length) return null;
  const slice = (Math.PI * 2) / items.length;
  const pointerAngle = (-Math.PI / 2 - wheelState.angle) % (Math.PI * 2);
  const norm = pointerAngle < 0 ? pointerAngle + Math.PI * 2 : pointerAngle;
  const idx = Math.floor(norm / slice) % items.length;
  return items[idx] || null;
}

function drawWheel() {
  if (!$wheelCanvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 520;
  if ($wheelCanvas.width !== size * dpr || $wheelCanvas.height !== size * dpr) {
    $wheelCanvas.width = size * dpr;
    $wheelCanvas.height = size * dpr;
  }
  const ctx = $wheelCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 6;
  ctx.clearRect(0, 0, size, size);

  const items = wheelState.items;
  if (!items.length) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 24, 38, 0.92)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.stroke();
    const colors = ['#584ca3', '#575ba0', '#385f85', '#3f7782', '#506e88', '#71648c', '#925e84', '#775994'];
    colors.forEach((color, i) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r - 4, i * Math.PI / 4, (i + 1) * Math.PI / 4);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r * .43, 0, Math.PI * 2);
    ctx.fillStyle = '#211f3c';
    ctx.fill();
    ctx.fillStyle = '#f3f0ff';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Добавьте два тайтла', cx, cy);
    if ($wheelLiveReadout) $wheelLiveReadout.textContent = 'Добавьте тайтлы для вращения';
    return;
  }

  const slice = (Math.PI * 2) / items.length;
  const pal = wheelState.style === 'space' ? WHEEL_SPACE_PALETTE : WHEEL_PALETTE;
  for (let i = 0; i < items.length; i++) {
    const start = wheelState.angle + i * slice;
    const end = start + slice;
    const mid = start + slice / 2;
    const posterImg = wheelState.style === 'covers' ? getWheelPosterImg(items[i].poster) : null;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = pal[i % pal.length];
    ctx.fill();

    if (posterImg) {
      ctx.clip();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(mid);
      const iw = posterImg.naturalWidth || 1;
      const ih = posterImg.naturalHeight || 1;
      const boxW = r;
      const boxH = Math.max(r * 0.95, 2 * r * Math.sin(Math.min(Math.PI / 2, slice / 2)) + 20);
      const scale = Math.max(boxW / iw, boxH / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(posterImg, r * 0.52 - dw / 2, -dh / 2, dw, dh);
      // Лёгкая подложка, чтобы обложка оставалась яркой и чёткой, а текст читался
      const shade = ctx.createLinearGradient(0, 0, r, 0);
      shade.addColorStop(0, 'rgba(10, 12, 20, 0.52)');
      shade.addColorStop(0.55, 'rgba(10, 12, 20, 0.14)');
      shade.addColorStop(1, 'rgba(10, 12, 20, 0.34)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, -boxH, r + 10, boxH * 2);
      ctx.restore();
    }
    ctx.restore();

    // Разделительная белая линия
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = wheelState.style === 'space' ? 'rgba(167, 139, 250, 0.75)' : 'rgba(255, 255, 255, 0.88)';
    ctx.stroke();

    // Название сектора
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(mid);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 6;
    const fontSize = items.length > 16 ? 11.5 : items.length > 10 ? 13 : 15;
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const maxChars = items.length > 14 ? 16 : 21;
    const rawTitle = items[i].title || '';
    const label = rawTitle.length > maxChars ? `${rawTitle.slice(0, maxChars - 1)}…` : rawTitle;
    ctx.fillText(label, r - 16, 0, r - 64);
    ctx.restore();
  }

  // Тонкий белый внешний обод
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = wheelState.style === 'space' ? '#a78bfa' : '#ffffff';
  ctx.stroke();

  // Центральный круг
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#141827';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = wheelState.style === 'space' ? '#a78bfa' : '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(items.length), cx, cy + 0.5);

  const pointed = getPointedWheelItem();
  if ($wheelLiveReadout && pointed) {
    $wheelLiveReadout.textContent = pointed.title;
  }
}

function renderWheelUI() {
  wheelState.history = getWheelHistory();
  if ($wheelTabItems) {
    $wheelTabItems.textContent = `На колесе (${wheelState.items.length})`;
    $wheelTabItems.classList.toggle('is-active', wheelState.sideTab === 'items');
  }
  if ($wheelTabHistory) {
    $wheelTabHistory.textContent = `История (${wheelState.history.length})`;
    $wheelTabHistory.classList.toggle('is-active', wheelState.sideTab === 'history');
  }
  if ($wheelHistClearBtn) {
    $wheelHistClearBtn.hidden = wheelState.sideTab !== 'history' || wheelState.history.length === 0;
  }
  if ($wheelSpinBtn) {
    $wheelSpinBtn.disabled = wheelState.spinning;
    $wheelSpinBtn.textContent = wheelState.spinning ? 'Крутимся…' : wheelState.items.length < 2 ? 'Добавить тайтл' : 'Крутить колесо';
  }
  if ($wheelItemsList) {
    if (wheelState.sideTab === 'history') {
      $wheelItemsList.innerHTML = wheelState.history.length
        ? wheelState.history.map(h => `
            <li class="wheel-item-row wheel-hist-row">
              ${h.poster ? `<img class="wheel-item-thumb" src="${esc(h.poster)}" alt="" loading="lazy">` : ''}
              <button type="button" class="wheel-hist-open" data-wh-source="${esc(h.source || 'shiki')}" data-wh-id="${esc(h.openId)}" data-wh-media="${esc(h.mediaType || 'anime')}">
                <span class="wheel-item-name">${esc(h.title)}</span>
                <span class="wheel-hist-meta ${h.outcome === 'eliminated' ? 'is-elim' : ''}">${h.outcome === 'eliminated' ? 'Выбыл' : 'Победитель'} · ${esc(formatNotifTime(h.at))}</span>
              </button>
              <button type="button" class="wheel-item-del" data-wheel-hist-del="${esc(h.id)}" title="Удалить из истории" aria-label="Удалить">×</button>
            </li>`).join('')
        : '<li class="wheel-empty">История прокруток пока пуста. Покрутите колесо, и результаты сохранятся здесь и в вашем аккаунте.</li>';
    } else {
      $wheelItemsList.innerHTML = wheelState.items.length
        ? wheelState.items.map((it, idx) => {
            const col = WHEEL_PALETTE[idx % WHEEL_PALETTE.length];
            return `
              <li class="wheel-item-row" style="box-shadow: inset -4px 0 0 ${col}">
                ${it.poster ? `<img class="wheel-item-thumb" src="${esc(it.poster)}" alt="" loading="lazy">` : ''}
                <span class="wheel-item-name">${esc(it.title)}</span>
                <button type="button" class="wheel-item-del" data-wheel-del="${esc(it.key)}" title="Убрать с колеса" aria-label="Убрать">×</button>
              </li>`;
          }).join('')
        : '<li class="wheel-empty">Добавьте хотя бы 2 тайтла из вашего списка или через поиск выше.</li>';
    }
  }
  drawWheel();
}

function addItemsToWheel(entries) {
  const existing = new Map(wheelState.items.map(x => [x.key, x]));
  let added = 0;
  for (const e of entries) {
    if (!e?.key || existing.has(e.key)) continue;
    if (existing.size >= 32) break;
    existing.set(e.key, {
      key: e.key,
      source: e.shikiId ? 'shiki' : (e.source || 'shiki'),
      id: String(e.shikiId || e.malId || e.id),
      mediaType: e.mediaType || 'anime',
      title: e.titleRu || e.title || 'Без названия',
      poster: e.poster || '',
    });
    added += 1;
  }
  wheelState.items = saveWheelItems([...existing.values()]);
  renderWheelUI();
  return added;
}

function spinWheel() {
  if (wheelState.spinning || wheelState.items.length < 2) return;
  wheelState.spinning = true;
  if ($wheelWinner) $wheelWinner.hidden = true;
  if ($wheelSpinBtn) {
    $wheelSpinBtn.disabled = true;
    $wheelSpinBtn.textContent = 'Крутимся…';
  }

  const controls = $wheelModal.querySelectorAll('.wheel-side-col, .wheel-modes-row');
  controls.forEach(panel => { panel.inert = true; });
  const sec = Math.max(0.5, Math.min(30, Number($wheelDuration?.value) || 5));
  const startAngle = wheelState.angle;
  const extraSpins = (Math.max(2, sec * 1.1) + Math.random() * 2.5) * Math.PI * 2;
  const targetAngle = startAngle + extraSpins;
  const dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : sec * 1000;
  const t0 = performance.now();

  const tick = now => {
    const p = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - p, 3.2);
    wheelState.angle = startAngle + (targetAngle - startAngle) * ease;
    drawWheel();
    if (p < 1) {
      requestAnimationFrame(tick);
      return;
    }
    wheelState.spinning = false;
    controls.forEach(panel => { panel.inert = false; });
    if ($wheelSpinBtn) {
      $wheelSpinBtn.disabled = false;
      $wheelSpinBtn.textContent = 'Крутить колесо';
    }
    const winner = getPointedWheelItem();
    if (winner && $wheelWinner) {
      if (wheelState.mode === 'elimination' && wheelState.items.length > 2) {
        addWheelHistory({ ...winner, outcome: 'eliminated' });
        wheelState.items = saveWheelItems(wheelState.items.filter(x => x.key !== winner.key));
        renderWheelUI();
        $wheelWinner.innerHTML = `
          ${winner.poster ? `<img src="${esc(winner.poster)}" alt="${esc(winner.title)}">` : ''}
          <span class="wheel-win-lbl is-elim">Выбыл (осталось ${wheelState.items.length})</span>
          <strong class="wheel-win-title">${esc(winner.title)}</strong>
          <div class="wheel-win-actions">
            <button type="button" class="btn-primary" id="wheel-spin-again">Крутить дальше</button>
            <button type="button" class="btn-secondary" id="wheel-hide-winner">Скрыть</button>
          </div>`;
        $wheelWinner.hidden = false;
      } else {
        const finalWinner = wheelState.mode === 'elimination' && wheelState.items.length === 2
          ? (wheelState.items.find(x => x.key !== winner.key) || winner)
          : winner;
        addWheelHistory({ ...finalWinner, outcome: 'winner' });
        if (wheelState.mode === 'elimination' && wheelState.items.length === 2) {
          wheelState.items = saveWheelItems([finalWinner]);
        }
        renderWheelUI();
        $wheelWinner.innerHTML = `
          ${finalWinner.poster ? `<img src="${esc(finalWinner.poster)}" alt="${esc(finalWinner.title)}">` : ''}
          <span class="wheel-win-lbl">Победитель</span>
          <strong class="wheel-win-title">${esc(finalWinner.title)}</strong>
          <div class="wheel-win-actions">
            <button type="button" class="btn-primary" id="wheel-open-winner" data-w-source="${esc(finalWinner.source)}" data-w-id="${esc(finalWinner.id)}" data-w-media="${esc(finalWinner.mediaType)}">Открыть</button>
            <button type="button" class="btn-danger" data-wheel-del="${esc(finalWinner.key)}">Удалить лот</button>
            <button type="button" class="btn-secondary" id="wheel-hide-winner">Скрыть</button>
          </div>`;
        $wheelWinner.hidden = false;
      }
    }
  };
  requestAnimationFrame(tick);
}

async function runWheelSearch() {
  const q = ($wheelSearchInput?.value || '').trim();
  if (!q || !$wheelSearchResults) return;
  $wheelSearchResults.hidden = false;
  $wheelSearchResults.innerHTML = '<div class="tl-char-hint">Ищем тайтлы…</div>';
  try {
    const res = await fetchCatalogPage({ media: state.media, source: 'shiki', view: 'top', page: 1, search: q, sort: 'default' });
    if ($wheelSearchInput.value.trim() !== q) return;
    wheelState.searchResults = (res.items || []).slice(0, 12);
    if (!wheelState.searchResults.length) {
      $wheelSearchResults.innerHTML = '<div class="tl-char-hint">Ничего не найдено</div>';
      return;
    }
    $wheelSearchResults.innerHTML = wheelState.searchResults.map(it => {
      const added = wheelState.items.some(w => w.key === it.key);
      return `
        <button type="button" class="tl-char-pick ${added ? 'is-added' : ''}" data-wheel-add-res="${esc(it.key)}">
          <img src="${esc(it.poster)}" alt="${esc(it.title)}" loading="lazy">
          <span>${esc(it.title)}</span>
          <span class="tl-char-badge">${added ? '✓' : '+'}</span>
        </button>`;
    }).join('');
  } catch {
    if ($wheelSearchInput.value.trim() !== q) return;
    $wheelSearchResults.innerHTML = '<div class="tl-char-hint">Ошибка поиска</div>';
  }
}

function openWheelModal() {
  if (!$wheelModal) return;
  wheelState.items = getWheelItems();
  if ($wheelWinner) $wheelWinner.hidden = true;
  renderWheelUI();
  $wheelModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeWheelModal() {
  if (!$wheelModal) return;
  $wheelModal.hidden = true;
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

$wheelBtn?.addEventListener('click', openWheelModal);
$wheelClose?.addEventListener('click', closeWheelModal);
$wheelModal?.addEventListener('click', e => { if (e.target === $wheelModal) closeWheelModal(); });
$wheelSpinBtn?.addEventListener('click', () => {
  if (wheelState.items.length >= 2) { spinWheel(); return; }
  if (wheelState.sideHidden) $wheelToggleSide.click();
  $wheelSearchInput?.focus();
  $wheelSearchInput?.scrollIntoView({ block: 'center' });
});
$wheelClearBtn?.addEventListener('click', () => {
  wheelState.items = saveWheelItems([]);
  if ($wheelWinner) $wheelWinner.hidden = true;
  renderWheelUI();
});
$wheelSearchInput?.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); runWheelSearch(); }
});
let wheelSearchDebounce = null;
$wheelSearchInput?.addEventListener('input', () => {
  clearTimeout(wheelSearchDebounce);
  const v = ($wheelSearchInput.value || '').trim();
  if (!v) {
    if ($wheelSearchResults) { $wheelSearchResults.hidden = true; $wheelSearchResults.innerHTML = ''; }
    return;
  }
  wheelSearchDebounce = setTimeout(() => runWheelSearch(), 320);
});
$wheelModal?.addEventListener('click', e => {
  const presetBtn = e.target.closest('[data-wheel-preset]');
  if (presetBtn) {
    const mode = presetBtn.dataset.wheelPreset;
    const list = getSectionEntries(state.media).filter(it => mode === 'all' || it.listStatus === mode);
    if (!list.length) { showToast('В текущем разделе пока пусто'); return; }
    const added = addItemsToWheel(list);
    showToast(added ? `Добавлено на колесо: ${added}` : 'Эти тайтлы уже на колесе');
    return;
  }
  const addResBtn = e.target.closest('[data-wheel-add-res]');
  if (addResBtn) {
    const item = wheelState.searchResults.find(x => x.key === addResBtn.dataset.wheelAddRes);
    if (item) {
      addItemsToWheel([item]);
      addResBtn.classList.add('is-added');
      const b = addResBtn.querySelector('.tl-char-badge');
      if (b) b.textContent = '✓';
    }
    return;
  }
  const delBtn = e.target.closest('[data-wheel-del]');
  if (delBtn) {
    wheelState.items = saveWheelItems(wheelState.items.filter(x => x.key !== delBtn.dataset.wheelDel));
    if ($wheelWinner) $wheelWinner.hidden = true;
    renderWheelUI();
    return;
  }
  if (e.target.closest('#wheel-spin-again')) {
    if ($wheelWinner) $wheelWinner.hidden = true;
    spinWheel();
    return;
  }
  const modeBtn = e.target.closest('[data-wheel-mode]');
  if (modeBtn) {
    wheelState.mode = modeBtn.dataset.wheelMode === 'elimination' ? 'elimination' : 'normal';
    document.querySelectorAll('[data-wheel-mode]').forEach(b => b.classList.toggle('is-active', b === modeBtn));
    return;
  }
  const styleBtn = e.target.closest('[data-wheel-style]');
  if (styleBtn) {
    wheelState.style = ['covers', 'classic', 'space'].includes(styleBtn.dataset.wheelStyle) ? styleBtn.dataset.wheelStyle : 'covers';
    document.querySelectorAll('[data-wheel-style]').forEach(b => b.classList.toggle('is-active', b === styleBtn));
    drawWheel();
    return;
  }
  if (e.target.closest('#wheel-hide-winner')) {
    if ($wheelWinner) $wheelWinner.hidden = true;
    return;
  }
  const tabBtn = e.target.closest('[data-wheel-tab]');
  if (tabBtn) {
    wheelState.sideTab = tabBtn.dataset.wheelTab === 'history' ? 'history' : 'items';
    renderWheelUI();
    return;
  }
  if (e.target.closest('#wheel-hist-clear-btn')) {
    clearWheelHistory();
    renderWheelUI();
    showToast('История колеса очищена');
    return;
  }
  const histDelBtn = e.target.closest('[data-wheel-hist-del]');
  if (histDelBtn) {
    removeWheelHistoryItem(histDelBtn.dataset.wheelHistDel);
    renderWheelUI();
    return;
  }
  const histOpenBtn = e.target.closest('[data-wh-id]');
  if (histOpenBtn && histOpenBtn.dataset.whId) {
    closeWheelModal();
    openModal(histOpenBtn.dataset.whSource || 'shiki', histOpenBtn.dataset.whId, true, { mediaType: histOpenBtn.dataset.whMedia || 'anime' });
    return;
  }
  const openWinBtn = e.target.closest('#wheel-open-winner');
  if (openWinBtn) {
    closeWheelModal();
    openModal(openWinBtn.dataset.wSource || 'shiki', openWinBtn.dataset.wId, true, { mediaType: openWinBtn.dataset.wMedia || 'anime' });
  }
});

$wheelToggleSide?.addEventListener('click', () => {
  wheelState.sideHidden = !wheelState.sideHidden;
  const layout = $wheelModal?.querySelector('.wheel-layout');
  layout?.classList.toggle('is-side-hidden', wheelState.sideHidden);
  $wheelToggleSide.textContent = wheelState.sideHidden ? 'Показать панель' : 'Скрыть панель';
});

const stepWheelDur = delta => {
  if (!$wheelDuration) return;
  const cur = Number($wheelDuration.value) || 5;
  const next = Math.max(0.5, Math.min(30, Math.round((cur + delta) * 2) / 2));
  $wheelDuration.value = String(next);
};
document.getElementById('wheel-dur-dec')?.addEventListener('click', () => {
  const cur = Number($wheelDuration?.value) || 5;
  stepWheelDur(cur <= 2 ? -0.5 : -1);
});
document.getElementById('wheel-dur-inc')?.addEventListener('click', () => {
  const cur = Number($wheelDuration?.value) || 5;
  stepWheelDur(cur < 2 ? 0.5 : 1);
});

$shareModal?.addEventListener('change', e => {
  const t = e.target;
  if (t?.id === 'share-opt-scores') shareModalState.showScores = t.checked;
  else if (t?.id === 'share-opt-eps') shareModalState.showEps = t.checked;
  else if (t?.id === 'share-opt-dates') shareModalState.showDates = t.checked;
  else if (t?.id === 'share-opt-notes') shareModalState.showNotes = t.checked;
  else if (t?.id === 'share-opt-nodrop') shareModalState.hideDropped = t.checked;
  else if (t?.id === 'share-opt-avatar') shareModalState.showAvatar = t.checked;
  else if (t?.dataset?.shareExKey) {
    if (t.checked) shareModalState.excluded.delete(t.dataset.shareExKey);
    else shareModalState.excluded.add(t.dataset.shareExKey);
  } else return;
  refreshShareModalLink();
});

document.addEventListener('keydown', e => {
  if (e.code === 'Space' && $wheelModal && !$wheelModal.hidden && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    spinWheel();
  }
});

// --- Старт ---
document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const fallback = image.dataset.imageFallback;
  if (!fallback) return;
  const alternate = safeImageUrl(image.dataset.posterFallback);
  delete image.dataset.posterFallback;
  if (alternate && image.src !== alternate) {
    image.src = alternate;
    const zoom = image.closest('[data-open-poster]');
    if (zoom) zoom.dataset.openPoster = alternate;
    return;
  }
  const key = image.closest('[data-card-key]')?.dataset.cardKey;
  const imported = key && (getListEntry(key) || cardIndex.get(key));
  if (imported?.source === 'lib' && !image.dataset.catalogCoverTried) loadCatalogCoverForLib(imported, image);
  delete image.dataset.imageFallback;
  const sideSlot = image.closest('.side-slot');
  if (sideSlot) {
    const failedSrc = image.getAttribute('src') || '';
    sidePool = sidePool.filter(c => c.image !== failedSrc);
    sideSlot.remove();
    return;
  }
  if (fallback === 'poster') image.src = PLACEHOLDER_SVG;
  else image.style.visibility = 'hidden';
}, true);
initStarPicker();
populateSeasons();
applyHashState();
// Показываем приветственную инструкцию один раз при самом первом заходе на сайт
try {
  if (!localStorage.getItem(ONBOARD_KEY) && !location.hash.includes('share=') && !location.hash.includes('anime=')) {
    setTimeout(() => {
      if ($modal.hidden && $authModal.hidden) openOnboardModal();
    }, 650);
  }
} catch {}
// Откладываем загрузку Firebase SDK, чтобы первый экран каталога отдавался максимально быстро.
// Если пользователь уже входил — восстанавливаем сессию сразу, без задержки.
if (sessionHint) {
  initAuth();
} else if (typeof requestIdleCallback === 'function') {
  requestIdleCallback(() => initAuth(), { timeout: 600 });
} else {
  setTimeout(initAuth, 350);
}
