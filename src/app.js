// KChoreo (kchoreo.com) — Interactive K-Pop Choreography & 8-Count Practice Studio

const KCHOREO_ASSET_VERSION = '';
const KCHOREO_ASSET_BASE = typeof window.__KCHOREO_BASE__ === 'string' ? window.__KCHOREO_BASE__ : '';
const KCHOREO_CLEAN_URLS = Boolean(window.__KCHOREO_CLEAN_URLS__);

function withAssetVersion(path) {
  const resolved = (KCHOREO_ASSET_BASE && !path.startsWith('/') && !/^https?:\/\//i.test(path))
    ? `${KCHOREO_ASSET_BASE}${path}`
    : path;
  return KCHOREO_ASSET_VERSION ? `${resolved}?v=${KCHOREO_ASSET_VERSION}` : resolved;
}

function isMobileViewport() {
  return Boolean(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
}

// Gracefully migrate legacy localStorage keys from choreosync_* -> kchoreo_*
(function migrateLegacyStorageKeys() {
  const keyMap = [
    ['choreosync_picker_song_sort', 'kchoreo_picker_song_sort'],
    ['choreosync_recent_songs_v1', 'kchoreo_recent_songs_v1'],
    ['choreosync_favorites_v1', 'kchoreo_favorites_v1'],
    ['choreosync_track_fixes_v1', 'kchoreo_track_fixes_v1'],
    ['choreosync_studio_left_collapsed_v2', 'kchoreo_studio_left_collapsed_v2'],
    ['choreosync_studio_right_collapsed_v2', 'kchoreo_studio_right_collapsed_v2'],
    ['choreosync_leadin', 'kchoreo_leadin'],
    ['choreosync_mirror', 'kchoreo_mirror']
  ];
  try {
    keyMap.forEach(([oldKey, newKey]) => {
      if (localStorage.getItem(newKey) === null) {
        const oldVal = localStorage.getItem(oldKey);
        if (oldVal !== null) {
          localStorage.setItem(newKey, oldVal);
        }
      }
    });
  } catch (e) {
    // Ignore storage access errors in restricted modes
  }
})();

let catalog = null;
let currentSongId = 'likey'; // default or initial
let currentSongData = null;
let currentDelayMs = 1516;

let activeLoop = null; // { type: 'section', startMs: number, endMs: number, leadInMs: number, name: string }
let lastTriggeredBeatIdx = -1;
let lastRenderedDuration = 0;
let lastRenderedSongId = '';
let isSeeking = false;
let isMirrored = true;
let leadInEnabled = true; // Enabled by default as requested
let pendingVersionSpeed = null;

// YouTube Player Instance
let ytPlayer = null;
let isYtReady = false;
let playbackPollInterval = null;

// Web Audio API Metronome
let audioCtx = null;
let metronomeEnabled = false;

// DOM Elements
const songSelect = document.getElementById('songSelect');
const videoCard = document.getElementById('videoCard');
const videoWrapper = document.getElementById('videoWrapper');
const videoClickOverlay = document.getElementById('videoClickOverlay');
const playPauseBtn = document.getElementById('playPauseBtn');
const playPauseIcon = document.getElementById('playPauseIcon');
const leadInToggleBtn = document.getElementById('leadInToggleBtn');
const leadInStatusBadge = document.getElementById('leadInStatusBadge');
const skipBackBtn = document.getElementById('skipBackBtn');
const prevSectionBtn = document.getElementById('prevSectionBtn');
const nextSectionBtn = document.getElementById('nextSectionBtn');
const skipForwardBtn = document.getElementById('skipForwardBtn');
const mirrorToggleBtn = document.getElementById('mirrorToggleBtn');
const mirrorStatusTag = document.getElementById('mirrorStatusTag');
const loopToggleBtn = document.getElementById('loopToggleBtn');
const loopStatusBadge = document.getElementById('loopStatusBadge');
const muteBtn = document.getElementById('muteBtn');
const volumeSlider = document.getElementById('volumeSlider');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const seekBar = document.getElementById('seekBar');
const seekBarTicks = document.getElementById('seekBarTicks');
const currentTimeLabel = document.getElementById('currentTimeLabel');
const durationLabel = document.getElementById('durationLabel');
const timelineTimeDisplay = document.getElementById('timelineTimeDisplay');
const timelineScrollViewport = document.getElementById('timelineScrollViewport');
const timelineScrollTrack = document.getElementById('timelineScrollTrack');
const structureTimeline = document.getElementById('structureTimeline');
const timelineSegments = document.getElementById('timelineSegments');
const timelinePlayhead = document.getElementById('timelinePlayhead');

// Two-Pane Choreo Picker Elements
const choreoPickerContainer = document.getElementById('choreoPickerContainer');
const choreoPickerBtn = document.getElementById('choreoPickerBtn');
const choreoPickerDropdown = document.getElementById('choreoPickerDropdown');
const pickerArtistImg = document.getElementById('pickerArtistImg');
const pickerArtistInitial = document.getElementById('pickerArtistInitial');
const pickerArtistSub = document.getElementById('pickerArtistSub');
const pickerSongTitle = document.getElementById('pickerSongTitle');
const pickerSongYear = document.getElementById('pickerSongYear');
const pickerSearchInput = document.getElementById('pickerSearchInput');
const pickerSearchClear = document.getElementById('pickerSearchClear');
const pickerCatalogStats = document.getElementById('pickerCatalogStats');
const pickerMobileCloseBtn = document.getElementById('pickerMobileCloseBtn');
const pickerMobileBackBar = document.getElementById('pickerMobileBackBar');
const pickerMobileBackBtn = document.getElementById('pickerMobileBackBtn');
const pickerMobileBackText = document.getElementById('pickerMobileBackText');
const pickerMobileStepLabel = document.getElementById('pickerMobileStepLabel');
const pickerArtistsList = document.getElementById('pickerArtistsList');
const pickerSongsColumn = document.getElementById('pickerSongsColumn');
const pickerSongsHeader = document.getElementById('pickerSongsHeader');
const pickerSongsList = document.getElementById('pickerSongsList');

// Export & Info Modal Elements
const exportDropdownWrapper = document.getElementById('exportDropdownWrapper');
const exportMenuBtn = document.getElementById('exportMenuBtn');
const exportDropdownMenu = document.getElementById('exportDropdownMenu');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const creditsInfoBtn = document.getElementById('creditsInfoBtn');
const creditsDialog = document.getElementById('creditsDialog');
const creditsWikiList = document.getElementById('creditsWikiList');
const creditsWikiCount = document.getElementById('creditsWikiCount');
const creditsWikiFilter = document.getElementById('creditsWikiFilter');
const shortcutsInfoBtn = document.getElementById('shortcutsInfoBtn');
const shortcutsDialog = document.getElementById('shortcutsDialog');
const shortcutsPickerKbd = document.getElementById('shortcutsPickerKbd');

// OS-Aware Shortcut Elements
const pickerShortcutBadge = document.getElementById('pickerShortcutBadge');
const pickerFooterShortcutKbd = document.getElementById('pickerFooterShortcutKbd');

// Top Bar Choreographer Credits, Version Switcher, Sources, Theme & Quick Favorite Elements
const headerChoreoCredits = document.getElementById('headerChoreoCredits');
const headerSourcesBtn = document.getElementById('headerSourcesBtn');
const studioVersionWrap = document.getElementById('studioVersionWrap');
const studioVersionSelect = document.getElementById('studioVersionSelect');
const altVersionBadge = document.getElementById('altVersionBadge');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const headerFavBtn = document.getElementById('headerFavBtn');
const headerFavBtnText = document.getElementById('headerFavBtnText');

// YouTube Error Fallback Overlay Elements
const videoErrorOverlay = document.getElementById('videoErrorOverlay');
const videoErrorReason = document.getElementById('videoErrorReason');
const videoErrorYoutubeLink = document.getElementById('videoErrorYoutubeLink');
const videoErrorSwitchVerBtn = document.getElementById('videoErrorSwitchVerBtn');
const videoErrorReportBtn = document.getElementById('videoErrorReportBtn');

// Primary Sources Modal & Backup Elements
const sourcesDialog = document.getElementById('sourcesDialog');
const sourcesDialogTitle = document.getElementById('sourcesDialogTitle');
const sourcesDialogSubtitle = document.getElementById('sourcesDialogSubtitle');
const sourcesDialogBody = document.getElementById('sourcesDialogBody');
const favExportBackupBtn = document.getElementById('favExportBackupBtn');
const favImportBackupBtn = document.getElementById('favImportBackupBtn');
const infoExportBackupBtn = document.getElementById('infoExportBackupBtn');
const infoImportBackupBtn = document.getElementById('infoImportBackupBtn');
const backupImportFileInput = document.getElementById('backupImportFileInput');

// Left Rail Recently Viewed & Favorites Elements
const studioRecentRail = document.getElementById('studioRecentRail');
const studioLeftTabRecentBtn = document.getElementById('studioLeftTabRecentBtn');
const studioLeftTabFavBtn = document.getElementById('studioLeftTabFavBtn');
const studioLeftFavCount = document.getElementById('studioLeftFavCount');
const studioLeftCollapseBtn = document.getElementById('studioLeftCollapseBtn');
const studioLeftExpandBtn = document.getElementById('studioLeftExpandBtn');
const studioLeftRecentPanel = document.getElementById('studioLeftRecentPanel');
const studioLeftFavPanel = document.getElementById('studioLeftFavPanel');
const studioLeftFavFolderRow = document.getElementById('studioLeftFavFolderRow');
const studioLeftFavFolderSelect = document.getElementById('studioLeftFavFolderSelect');
const studioLeftFavList = document.getElementById('studioLeftFavList');
const studioLeftManageFavsBtn = document.getElementById('studioLeftManageFavsBtn');
const recentViewedChips = document.getElementById('recentViewedChips');

// Right Rail Studio Inline Notes & Smart Fix Wizard Elements
const studioRightRail = document.getElementById('studioRightRail');
const studioTabNotesBtn = document.getElementById('studioTabNotesBtn');
const studioTabFixBtn = document.getElementById('studioTabFixBtn');
const studioFixActiveDot = document.getElementById('studioFixActiveDot');
const studioRightCollapseBtn = document.getElementById('studioRightCollapseBtn');
const studioRightExpandBtn = document.getElementById('studioRightExpandBtn');
const studioMobileDock = document.getElementById('studioMobileDock');
const studioMobileDockCloseBtn = document.getElementById('studioMobileDockCloseBtn');
const studioMobileFavCount = document.getElementById('studioMobileFavCount');
const studioMobileFixDot = document.getElementById('studioMobileFixDot');
const studioNotesPanel = document.getElementById('studioNotesPanel');
const studioFixPanel = document.getElementById('studioFixPanel');
const studioFavBtn = document.getElementById('studioFavBtn');
const studioFavBtnText = document.getElementById('studioFavBtnText');
const studioFolderSelect = document.getElementById('studioFolderSelect');
const studioQuickNewFolderBtn = document.getElementById('studioQuickNewFolderBtn');
const studioInlineLabelsChips = document.getElementById('studioInlineLabelsChips');
const studioInlineLabelInput = document.getElementById('studioInlineLabelInput');
const studioInlineLabelColor = document.getElementById('studioInlineLabelColor');
const studioInlineAddLabelBtn = document.getElementById('studioInlineAddLabelBtn');
const studioInlineLabelSuggestions = document.getElementById('studioInlineLabelSuggestions');
const studioInlineNoteInput = document.getElementById('studioInlineNoteInput');
const studioInlineSaveStatus = document.getElementById('studioInlineSaveStatus');
const studioNoteSuggestionsRow = document.getElementById('studioNoteSuggestionsRow');
const studioInlineClearNoteBtn = document.getElementById('studioInlineClearNoteBtn');
const studioFixOverrideBanner = document.getElementById('studioFixOverrideBanner');
const studioFixOverrideSummary = document.getElementById('studioFixOverrideSummary');
const studioFixGithubIssueBtn = document.getElementById('studioFixGithubIssueBtn');
const studioFixCopyIssueBtn = document.getElementById('studioFixCopyIssueBtn');
const studioFixResetBtn = document.getElementById('studioFixResetBtn');
const studioFixWizardHost = document.getElementById('studioFixWizardHost');
const KCHOREO_GITHUB_REPO = 'kocijan/kchoreo';

// View Navigation & Homepage Elements
const logoHomeBtn = document.getElementById('logoHomeBtn');
const navHomeBtn = document.getElementById('navHomeBtn');
const navFavoritesBtn = document.getElementById('navFavoritesBtn');
const navFavCount = document.getElementById('navFavCount');
const navStudioBtn = document.getElementById('navStudioBtn');
const homeView = document.getElementById('homeView');
const studioView = document.getElementById('studioView');
const homeStatChoreos = document.getElementById('homeStatChoreos');
const homeStatArtists = document.getElementById('homeStatArtists');
const homeSearchWrap = document.getElementById('homeSearchWrap');
const homeSearchInput = document.getElementById('homeSearchInput');
const homeSearchClear = document.getElementById('homeSearchClear');
const homeSearchAutocomplete = document.getElementById('homeSearchAutocomplete');
const homeFilterTabs = document.querySelectorAll('.home-filter-tab');
const homeFavTabCount = document.getElementById('homeFavTabCount');
const homeActiveArtistBar = document.getElementById('homeActiveArtistBar');
const homeDiscoverContent = document.getElementById('homeDiscoverContent');
const homeTrendingGrid = document.getElementById('homeTrendingGrid');
const homeRecentGrid = document.getElementById('homeRecentGrid');
const homeAllTimeGrid = document.getElementById('homeAllTimeGrid');
const homeArtistsGrid = document.getElementById('homeArtistsGrid');
const homeChoreosGrid = document.getElementById('homeChoreosGrid');
const homeArtistFilterSelect = document.getElementById('homeArtistFilterSelect');
const homeChoreoFilterSelect = document.getElementById('homeChoreoFilterSelect');
const homeAgencyFilterEl = document.getElementById('homeAgencyFilter');
const homeYearFilterEl = document.getElementById('homeYearFilter');
const homeClearFacetsBtn = document.getElementById('homeClearFacetsBtn');
const homeFilteredSection = document.getElementById('homeFilteredSection');
const homeFilteredTitle = document.getElementById('homeFilteredTitle');
const homeFilteredCount = document.getElementById('homeFilteredCount');
const homeViewCardsBtn = document.getElementById('homeViewCardsBtn');
const homeViewTableBtn = document.getElementById('homeViewTableBtn');
const homeSortSelect = document.getElementById('homeSortSelect');
const homeFilteredGrid = document.getElementById('homeFilteredGrid');
const homeFilteredTableWrap = document.getElementById('homeFilteredTableWrap');
const homeLoadMoreWrap = document.getElementById('homeLoadMoreWrap');
const homeLoadMoreBtn = document.getElementById('homeLoadMoreBtn');
const homeNonVideoSection = document.getElementById('homeNonVideoSection');
const homeNonVideoTitle = document.getElementById('homeNonVideoTitle');
const homeNonVideoCount = document.getElementById('homeNonVideoCount');
const homeNonVideoList = document.getElementById('homeNonVideoList');

// Favorites Workspace & Dialog Elements
const homeFavoritesSection = document.getElementById('homeFavoritesSection');
const favSummarySub = document.getElementById('favSummarySub');
const favViewListBtn = document.getElementById('favViewListBtn');
const favViewMapBtn = document.getElementById('favViewMapBtn');
const favNewFolderBtn = document.getElementById('favNewFolderBtn');
const favFoldersBar = document.getElementById('favFoldersBar');
const favSearchInput = document.getElementById('favSearchInput');
const favLabelFilterBar = document.getElementById('favLabelFilterBar');
const favCardsContainer = document.getElementById('favCardsContainer');

const favFolderDialog = document.getElementById('favFolderDialog');
const favFolderDialogTitle = document.getElementById('favFolderDialogTitle');
const favFolderForm = document.getElementById('favFolderForm');
const favFolderNameInput = document.getElementById('favFolderNameInput');
const favFolderEmojiRow = document.getElementById('favFolderEmojiRow');
const favFolderColorRow = document.getElementById('favFolderColorRow');
const favFolderCancelBtn = document.getElementById('favFolderCancelBtn');

const favNoteDialog = document.getElementById('favNoteDialog');
const favNoteSongSubtitle = document.getElementById('favNoteSongSubtitle');
const favNoteForm = document.getElementById('favNoteForm');
const favNoteFolderSelect = document.getElementById('favNoteFolderSelect');
const favNoteLabelsChips = document.getElementById('favNoteLabelsChips');
const favNoteLabelInput = document.getElementById('favNoteLabelInput');
const favNoteLabelColor = document.getElementById('favNoteLabelColor');
const favNoteAddLabelBtn = document.getElementById('favNoteAddLabelBtn');
const favNotePendingChoreoPreset = document.getElementById('favNotePendingChoreoPreset');
const favNoteTextarea = document.getElementById('favNoteTextarea');
const favNoteClearBtn = document.getElementById('favNoteClearBtn');
const favNoteCancelBtn = document.getElementById('favNoteCancelBtn');

const confirmActionDialog = document.getElementById('confirmActionDialog');
const confirmActionTitle = document.getElementById('confirmActionTitle');
const confirmActionMessage = document.getElementById('confirmActionMessage');
const confirmActionCancelBtn = document.getElementById('confirmActionCancelBtn');
const confirmActionOkBtn = document.getElementById('confirmActionOkBtn');

// Platform Detection for Idiomatic Shortcuts
const IS_MAC_OS = (() => {
  try {
    const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '';
    return /mac|iphone|ipad|ipod/i.test(plat);
  } catch (e) {
    return false;
  }
})();
const PRIMARY_SHORTCUT_LABEL = IS_MAC_OS ? '⌘K' : 'Ctrl+K';

// Catalog, Theme & Workspace Storage Keys (KChoreo)
const COLOR_SCHEME_STORAGE_KEY = 'kchoreo_color_scheme';
const PICKER_SONG_SORT_STORAGE_KEY = 'kchoreo_picker_song_sort';
const RECENT_STORAGE_KEY = 'kchoreo_recent_songs_v1';
const FAVORITES_STORAGE_KEY = 'kchoreo_favorites_v1';
const TRACK_FIXES_STORAGE_KEY = 'kchoreo_track_fixes_v1';
const STUDIO_LEFT_COLLAPSED_KEY = 'kchoreo_studio_left_collapsed_v2';
const STUDIO_RIGHT_COLLAPSED_KEY = 'kchoreo_studio_right_collapsed_v2';
const LEADIN_STORAGE_KEY = 'kchoreo_leadin';
const MIRROR_STORAGE_KEY = 'kchoreo_mirror';
const HOME_VIEW_MODE_STORAGE_KEY = 'kchoreo_home_view_mode';

let catalogArtists = [];
let catalogSongs = {};
let catalogChoreographers = [];
let choreographerById = {};
let choreographerByName = {};
let sourcesDataCache = null;
let sourcesLoadPromise = null;
let activeVideoVersionIdx = 0;
let activeVideoYoutubeId = '';
let selectedArtistId = 'twice';
let currentPickerQuery = '';
let isPickerOpen = false;
let pickerSongSort = (() => {
  try {
    const saved = localStorage.getItem(PICKER_SONG_SORT_STORAGE_KEY);
    return saved === 'newest' || saved === 'popular' ? saved : 'popular';
  } catch (e) {
    return 'popular';
  }
})();
let pickerFocusColumn = 'artists'; // 'artists' | 'songs'
let pickerFocusedIndex = -1;

// Homepage, Autocomplete, Recent, Favorites & Studio Dock State
let currentViewMode = 'home';
let homeActiveTab = 'discover';
let homeSearchQuery = '';
let homeArtistFilter = null;
let homeChoreoFilter = null;
let homeAgencyFilter = '';
let homeYearFilter = '';
let homeDisplayMode = (() => {
  try {
    return localStorage.getItem(HOME_VIEW_MODE_STORAGE_KEY) === 'table' ? 'table' : 'cards';
  } catch (e) {
    return 'cards';
  }
})();
let homeSortBy = 'trending';
let homeVisibleLimit = 48;
let homeAutocompleteItems = [];
let homeAutocompleteActiveIdx = -1;

let recentSongIds = [];
let isStudioLeftCollapsed = false; // Open by default
let studioLeftActiveTab = 'recent'; // 'recent' | 'favorites'
let studioLeftFavFolder = 'all';
let isStudioRightCollapsed = true; // Minimized by default
let studioRightActiveTab = 'notes'; // 'notes' | 'fix'
let inlineNoteSaveTimer = null;

let favoritesState = { items: [], folders: [], viewMode: 'list' };
let favActiveFolder = 'all'; // 'all' | 'ungrouped' | folderId
let favActiveLabel = null;
let favSearchQuery = '';
let draggedFavSongId = null;
let editingFolderId = null;
let editingFolderEmoji = '📁';
let editingFolderColor = '#ff3366';
let editingNoteSongId = null;
let editingNoteLabels = [];

// Local Track Fixes / Guided Issue Wizard State
let rawCurrentSongData = null;
let savedTrackFixes = {}; // { [songId]: [fixOp, ...] }
let fixWizardState = { step: 'root', category: null, targetIdx: null, targetIsGap: false, subAction: null };

function shrinkWikimediaThumb(url, width = 120) {
  if (!url || typeof url !== 'string') return url;
  if (url.includes('/wikipedia/commons/thumb/')) {
    return url
      .replace(/^https?:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/thumb\//i, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/')
      .replace(/(\/wikipedia\/commons\/thumb\/.+?\/)\d+px-/, `$1${width}px-`);
  }
  const m = url.match(
    /^https?:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2}\/([^/?#]+\.(?:jpe?g|png)))(\?.*)?$/i
  );
  if (m) {
    const relPath = m[1];
    const fname = m[2];
    const qs = (m[3] || '').replace('utm_content=thumbnail_unscaled', 'utm_content=thumbnail');
    return `https://thumb.wikimedia.org/wikipedia/commons/thumb/${relPath}/${width}px-${fname}${qs}`;
  }
  return url;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function kcIcon(name, extraClass = '') {
  const cls = extraClass ? `kc-icon ${extraClass}` : 'kc-icon';
  return `<svg class="${cls}" aria-hidden="true"><use href="#ic-${name}"/></svg>`;
}

// --- Liberal Multi-Token + Acronym Search (matches partial artist + partial song + acronyms like "tw tif" + K-pop aliases) ---
const ARTIST_SEARCH_ALIASES = {
  'twice': 'tw',
  'stray kids': 'skz sk straykids',
  'blackpink': 'bp black pink',
  'red velvet': 'rv redvelvet',
  'tomorrow x together': 'txt tomorrowxtogether',
  'tomorrow x together (txt)': 'txt tomorrow x together',
  'le sserafim': 'lsf ls lesserafim sserafim',
  'zerobaseone': 'zb1 zero base one',
  'i-dle': 'gidle g-idle (g)i-dle idle',
  '(g)i-dle': 'gidle g-idle idle i-dle',
  'girls\' generation': 'snsd gg girlsgeneration',
  'girls\' generation (snsd)': 'snsd gg girlsgeneration',
  'seventeen': 'svt 17',
  'kiss of life': 'kiof kol kissoflife',
  'babymonster': 'bm baemon baby monster',
  'newjeans': 'nj njz new jeans',
  'monsta x': 'mx monstax',
  'super junior': 'suju sj superjunior',
  'bigbang': 'bb big bang',
  'wjsn': 'cosmic girls wjsn',
  'iz*one': 'izone iz one',
  'izone': 'iz*one iz one',
  'f(x)': 'fx',
  't-ara': 'tara',
  'fromis_9': 'fromis9 fromis 9',
  'oh my girl': 'omg ohmygirl',
  'nct dream': 'nctdream',
  'nct 127': 'nct127',
  'the boyz': 'tbz theboyz',
  'misamo': 'mi sa mo twice',
  'boynextdoor': 'bnd boy next door',
  'enhypen': 'enha',
  'everglow': 'eg',
};

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`\-_.:/()\[\]&!?*,+·—–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildAcronymsForNormalized(normStr) {
  const words = String(normStr || '').split(' ').filter(Boolean);
  if (words.length < 2) return [];
  const res = new Set();
  res.add(words.map((w) => w[0]).join(''));
  for (let i = 0; i < words.length; i++) {
    let acc = words[i][0];
    for (let j = i + 1; j < Math.min(words.length, i + 6); j++) {
      acc += words[j][0];
      res.add(acc);
    }
  }
  return Array.from(res);
}

function getSongSearchCorpus(song, extraText = '') {
  if (!song) return { norm: '', compact: '', titleAcronyms: new Set(), artistAcronyms: new Set() };
  const artistLower = (song.artist || '').toLowerCase().trim();
  const aliasStr = ARTIST_SEARCH_ALIASES[artistLower] || '';
  const choreoStr = (song.choreographers || []).filter((c) => c && c !== 'Unknown').join(' ');
  const releaseStr = formatSongReleaseDate(song);
  const titleNorm = normalizeSearchText(song.title || '');
  const artistNorm = normalizeSearchText(song.artist || '');
  const titleAcronyms = new Set(buildAcronymsForNormalized(titleNorm));
  const artistAcronyms = new Set(buildAcronymsForNormalized(artistNorm));
  if (aliasStr) {
    aliasStr.split(/\s+/).filter(Boolean).forEach((a) => artistAcronyms.add(normalizeSearchText(a)));
  }

  const raw = [
    song.artist,
    song.artist_korean,
    aliasStr,
    song.title,
    song.agency,
    choreoStr,
    releaseStr,
    song.year ? String(song.year) : '',
    song.id,
    extraText,
  ]
    .filter(Boolean)
    .join(' ');
  const norm = normalizeSearchText(raw);
  const compact = norm.replace(/\s+/g, '');
  return { norm, compact, titleAcronyms, artistAcronyms };
}

function matchesLiberalSearch(song, rawQuery, extraText = '') {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return true;
  const tokens = qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const { norm, compact, titleAcronyms, artistAcronyms } = getSongSearchCorpus(song, extraText);
  return tokens.every(
    (tok) =>
      norm.includes(tok) ||
      compact.includes(tok) ||
      titleAcronyms.has(tok) ||
      artistAcronyms.has(tok)
  );
}

function scoreLiberalSearchMatch(song, rawQuery) {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 0;
  const titleNorm = normalizeSearchText(song.title || '');
  const artistNorm = normalizeSearchText(song.artist || '');
  const titleAcronyms = new Set(buildAcronymsForNormalized(titleNorm));
  const artistAcronyms = new Set(buildAcronymsForNormalized(artistNorm));
  const aliasWords = (ARTIST_SEARCH_ALIASES[(song.artist || '').toLowerCase()] || '').split(/\s+/).filter(Boolean);
  aliasWords.forEach((a) => artistAcronyms.add(normalizeSearchText(a)));

  const combined = `${artistNorm} ${titleNorm}`.trim();
  const tokens = qNorm.split(' ').filter(Boolean);
  let score = 0;
  if (titleNorm === qNorm || combined === qNorm) score += 110;
  if (titleAcronyms.has(qNorm)) score += 80;
  if (titleNorm.startsWith(qNorm)) score += 60;
  if (artistNorm.startsWith(qNorm)) score += 45;
  if (combined.includes(qNorm)) score += 35;

  let matchedArtist = false;
  let matchedTitle = false;
  tokens.forEach((tok) => {
    if (titleAcronyms.has(tok)) {
      score += 55;
      matchedTitle = true;
    } else if (titleNorm.includes(tok)) {
      score += 20;
      matchedTitle = true;
    }
    if (artistNorm === tok || artistAcronyms.has(tok)) {
      score += 32;
      matchedArtist = true;
    } else if (artistNorm.startsWith(tok) || artistNorm.includes(tok)) {
      score += 18;
      matchedArtist = true;
    }
  });
  if (matchedArtist && matchedTitle) score += 35;
  return score;
}

function getSongReleaseDateKey(song) {
  if (!song) return '';
  if (song.dance_practice_release_date) {
    return String(song.dance_practice_release_date).slice(0, 10);
  }
  if (song.year) {
    return `${String(song.year).padStart(4, '0')}-00-00`;
  }
  return '';
}

function formatSongReleaseDate(song) {
  if (!song) return '';
  if (song.dance_practice_release_date) {
    return String(song.dance_practice_release_date).slice(0, 10);
  }
  return song.year ? String(song.year) : '';
}

const YT_THUMB_QUALITIES_HOME = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault'];
const YT_THUMB_QUALITIES_COMPACT = ['sddefault', 'hqdefault', 'mqdefault'];

function getYoutubeThumbUrl(song, quality = 'maxresdefault') {
  if (!song) return '';
  if (song.youtube_id) return `https://img.youtube.com/vi/${song.youtube_id}/${quality}.jpg`;
  return song.thumbnail_url || '';
}

function getYoutubeThumbChain(song, tier = 'home') {
  if (!song) return [];
  if (!song.youtube_id) return song.thumbnail_url ? [song.thumbnail_url] : [];
  const qualities = tier === 'compact' ? YT_THUMB_QUALITIES_COMPACT : YT_THUMB_QUALITIES_HOME;
  return qualities.map((q) => `https://img.youtube.com/vi/${song.youtube_id}/${q}.jpg`);
}

function applyThumbFallbackHandlers(imgEl, urls) {
  if (!imgEl || !Array.isArray(urls) || urls.length <= 1) return;
  let idx = 0;
  const advance = () => {
    idx += 1;
    if (idx < urls.length) {
      imgEl.src = urls[idx];
    }
  };
  imgEl.addEventListener('error', advance);
  imgEl.addEventListener('load', () => {
    // YouTube returns a 120x90 grey placeholder (HTTP 200) when maxresdefault/sddefault is unavailable.
    if (imgEl.naturalWidth > 0 && imgEl.naturalWidth <= 120 && idx < urls.length - 1) {
      advance();
    }
  });
}

const CANONICAL_ALIASES = {
  'icsm': 'twice-i-cant-stop-me',
  'i_cant_stop_me': 'twice-i-cant-stop-me',
  'likey': 'twice-likey',
  'fancy': 'twice-fancy'
};

const timeSigTag = document.getElementById('timeSigTag');
const timeSigVal = document.getElementById('timeSigVal');
const bpmVal = document.getElementById('bpmVal');
const mobileBpmVal = document.getElementById('mobileBpmVal');
const homeHero = document.getElementById('homeHero');
const countsRowWrapper = document.getElementById('countsRowWrapper');

const currentSectionBadge = document.getElementById('currentSectionBadge');
const sectionTransitionCue = document.getElementById('sectionTransitionCue');

const metronomeToggle = document.getElementById('metronomeToggle');
const metronomeVolume = document.getElementById('metronomeVolume');
const currentCountDisplay = document.getElementById('currentCountDisplay');
const beatCircles = document.querySelectorAll('.beat-circle');

const speedButtons = document.querySelectorAll('#speedButtons .btn, #speedButtons .btn-mini');

// Track recent section navigation clicks so rapid [Prev]/[Next] clicks step cleanly even during 1-bar lead-ins
let lastNavTargetIdx = null;
let lastNavAtMs = 0;

// --- Compact v2 Song Package Hydration & Dehydration ---
function hydrateSongData(pkg) {
  if (!pkg || typeof pkg !== 'object') return pkg;
  if (Array.isArray(pkg.beats) && pkg.beats.length > 0) {
    if (!pkg.minor_markers) pkg.minor_markers = pkg.beats;
    return pkg;
  }
  if (!pkg.beat_grid || !Array.isArray(pkg.beat_grid.dance_ms)) {
    return pkg;
  }

  const { dance_ms = [], counts = [], shifts = [] } = pkg.beat_grid;
  const delayMs = (pkg.metadata && pkg.metadata.delay_ms) || 0;
  const markers = pkg.major_markers || [];
  const n = dance_ms.length;

  const halfFlags = new Array(n).fill(false);
  const warnFlags = new Array(n).fill(false);
  const cueList = new Array(n).fill(null);

  shifts.forEach((sh) => {
    const st = Math.max(0, sh.start || 0);
    const en = Math.min(n, sh.end || 0);
    for (let i = st; i < en; i++) {
      if (sh.half_measure) halfFlags[i] = true;
      warnFlags[i] = true;
      cueList[i] = sh.cue || null;
    }
  });

  const beats = new Array(n);
  let secIdx = 0;
  for (let i = 0; i < n; i++) {
    const dMs = dance_ms[i];
    while (secIdx + 1 < markers.length) {
      const nextStart = markers[secIdx + 1].dance_start_ms !== undefined
        ? markers[secIdx + 1].dance_start_ms
        : (markers[secIdx + 1].song_start_ms + delayMs);
      if (dMs >= nextStart) {
        secIdx++;
      } else {
        break;
      }
    }
    const sec = markers[secIdx];
    const cnt = counts[i] || 1;
    const isHalf = halfFlags[i];
    beats[i] = {
      beat_idx: i,
      dance_ms: dMs,
      song_ms: dMs - delayMs,
      count: cnt,
      is_downbeat: cnt === 1,
      is_bar_downbeat: cnt === 1 || (!isHalf && cnt === 5),
      is_half_measure: isHalf,
      section_name: sec ? sec.name : '',
      section_type: sec ? sec.type : '',
      warn_phase_shift: warnFlags[i],
      transition_cue: cueList[i]
    };
  }

  pkg.beats = beats;
  pkg.minor_markers = beats;
  return pkg;
}

function dehydrateSongData(pkg) {
  if (!pkg) return pkg;
  if (pkg.beat_grid) {
    return {
      format_version: pkg.format_version || 2,
      metadata: pkg.metadata,
      major_markers: pkg.major_markers,
      beat_grid: pkg.beat_grid
    };
  }
  return pkg;
}

// --- Helper: Verify YouTube Player matches the currently loaded song / active version ---
function isYtPlayerSyncedToCurrentSong() {
  if (!ytPlayer || !currentSongData || !currentSongData.metadata) {
    return false;
  }
  const desiredId = activeVideoYoutubeId || currentSongData.metadata.youtube_id;
  if (!desiredId) return false;
  if (typeof ytPlayer.getVideoData === 'function') {
    const vd = ytPlayer.getVideoData();
    if (vd && vd.video_id) {
      return vd.video_id === desiredId;
    }
  }
  if (typeof ytPlayer.getVideoUrl === 'function') {
    const url = ytPlayer.getVideoUrl() || '';
    return url.includes(desiredId);
  }
  return false;
}

// --- Helper: Consistent Song Total Duration Calculation ---
function getSongTotalSeconds() {
  if (isYtPlayerSyncedToCurrentSong() && ytPlayer.getDuration && ytPlayer.getDuration() > 0) {
    return ytPlayer.getDuration();
  }
  if (currentSongData) {
    if (currentSongData.metadata.dance_duration_ms) {
      return currentSongData.metadata.dance_duration_ms / 1000;
    }
    if (currentSongData.metadata.duration_ms) {
      return (currentSongData.metadata.duration_ms + currentDelayMs) / 1000;
    }
  }
  return 210;
}

// --- Dynamic Duration Synchronization (Prevents leftover state on song changes) ---
function checkAndSyncDuration() {
  if (!isYtPlayerSyncedToCurrentSong() || !ytPlayer.getDuration) return;
  const dur = ytPlayer.getDuration();
  if (dur > 0 && (Math.abs(dur - lastRenderedDuration) > 0.5 || currentSongId !== lastRenderedSongId)) {
    lastRenderedDuration = dur;
    lastRenderedSongId = currentSongId;
    renderTimeline();
    renderSeekBarTicks();
    if (durationLabel) durationLabel.textContent = formatTime(dur);
  }
}

// --- Web Audio Metronome ---
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playClick(isDownbeat = false) {
  if (!metronomeEnabled || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  const freq = isDownbeat ? 1200 : 800;
  const dur = isDownbeat ? 0.05 : 0.03;
  const vol = parseFloat(metronomeVolume ? metronomeVolume.value : 0.4) || 0.4;

  osc.type = isDownbeat ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(audioCtx.currentTime);
  osc.stop(audioCtx.currentTime + dur);
}

// --- YouTube IFrame API Initialization ---
window.onYouTubeIframeAPIReady = function() {
  ytPlayer = new YT.Player('youtubePlayer', {
    height: '100%',
    width: '100%',
    videoId: 'aHN1dK2UxE4', // LIKEY default
    playerVars: {
      autoplay: 0,
      controls: 0,
      modestbranding: 1,
      rel: 0,
      fs: 0,
      playsinline: 1,
      disablekb: 1,
      iv_load_policy: 3,
      cc_load_policy: 0,
      cc_lang_pref: 'none'
    },
    events: {
      onReady: onPlayerReady,
      onStateChange: onPlayerStateChange,
      onError: onPlayerError
    }
  });
};

function disableCaptions() {
  if (!ytPlayer) return;
  try {
    if (typeof ytPlayer.unloadModule === 'function') {
      ytPlayer.unloadModule('captions');
      ytPlayer.unloadModule('cc');
    }
    if (typeof ytPlayer.setOption === 'function') {
      ytPlayer.setOption('captions', 'track', {});
      ytPlayer.setOption('cc', 'track', {});
    }
  } catch (e) {
    // Caption module may not be active yet
  }
}

function onPlayerReady(event) {
  isYtReady = true;
  console.log('YouTube Player Ready');
  disableCaptions();
  if (currentSongData && currentSongData.metadata) {
    const desiredId = activeVideoYoutubeId || currentSongData.metadata.youtube_id;
    const currentVideoUrl = ytPlayer.getVideoUrl ? ytPlayer.getVideoUrl() : '';
    if (desiredId && !currentVideoUrl.includes(desiredId)) {
      ytPlayer.cueVideoById(desiredId);
      disableCaptions();
    }
  }

  checkAndSyncDuration();

  // Initialize continuous high-frequency poll for 40-60fps tracking
  if (!playbackPollInterval) {
    playbackPollInterval = setInterval(onPlaybackTick, 25);
  }
}

function onPlayerStateChange(event) {
  if (event.data === YT.PlayerState.PLAYING) {
    hideVideoErrorOverlay();
    if (playPauseIcon) playPauseIcon.textContent = '⏸';
    initAudio();
    if (pendingVersionSpeed && ytPlayer && typeof ytPlayer.setPlaybackRate === 'function') {
      try {
        ytPlayer.setPlaybackRate(pendingVersionSpeed);
      } catch (e) {}
      pendingVersionSpeed = null;
    }
  } else {
    if (playPauseIcon) playPauseIcon.textContent = '▶';
  }

  // Check and sync exact video duration when loaded or cued
  checkAndSyncDuration();
}

function hideVideoErrorOverlay() {
  if (videoErrorOverlay) videoErrorOverlay.classList.add('hidden');
}

function showVideoErrorOverlay(code) {
  if (!videoErrorOverlay) return;
  const songMeta = currentSongId ? catalogSongs[currentSongId] : null;
  const ytId = activeVideoYoutubeId || (songMeta && songMeta.youtube_id) || (currentSongData && currentSongData.metadata && currentSongData.metadata.youtube_id) || '';
  const reasons = {
    2: 'Invalid YouTube video ID for this choreography.',
    5: 'Your browser could not play this embedded video stream right now.',
    100: 'This YouTube video has been removed, made private, or is unavailable in your region.',
    101: 'The video owner has disabled playback on embedded websites.',
    150: 'The video owner has disabled playback on embedded websites.'
  };
  if (videoErrorReason) {
    videoErrorReason.textContent =
      reasons[code] || 'This video could not be loaded inside the embedded player. You can watch it directly on YouTube or try another version.';
  }
  if (videoErrorYoutubeLink) {
    videoErrorYoutubeLink.href = ytId ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}` : 'https://www.youtube.com/';
  }
  const versions = (songMeta && Array.isArray(songMeta.dance_practice_versions) ? songMeta.dance_practice_versions : []);
  if (videoErrorSwitchVerBtn) {
    videoErrorSwitchVerBtn.classList.toggle('hidden', versions.length < 2);
  }
  videoErrorOverlay.classList.remove('hidden');
}

function onPlayerError(event) {
  const code = event && typeof event.data === 'number' ? event.data : -1;
  console.warn('YouTube Player Error:', code, 'song:', currentSongId, 'ytId:', activeVideoYoutubeId);
  showVideoErrorOverlay(code);
}

// --- Video Controls ---
function togglePlayPause() {
  if (!ytPlayer || !ytPlayer.getPlayerState) return;
  const state = ytPlayer.getPlayerState();
  if (state === YT.PlayerState.PLAYING) {
    ytPlayer.pauseVideo();
  } else {
    initAudio();
    ytPlayer.playVideo();
  }
}

// Seek to a target time in seconds
// cancelLoopIfOutside: if true and seek is outside the current loop, cancels the loop!
function seekTo(seconds, cancelLoopIfOutside = true) {
  if (!ytPlayer || !ytPlayer.seekTo) return;
  const targetMs = seconds * 1000;

  if (cancelLoopIfOutside && activeLoop) {
    const effectiveStartMs = (leadInEnabled && activeLoop.leadInMs != null) ? activeLoop.leadInMs : activeLoop.startMs;
    // Tolerance buffer: 250ms before effective start, 200ms after end
    if (targetMs < effectiveStartMs - 250 || targetMs >= activeLoop.endMs + 200) {
      clearActiveLoop();
    }
  }

  ytPlayer.seekTo(seconds, true);
  onPlaybackTick();
  const totalSec = getSongTotalSeconds();
  if (totalSec > 0) {
    const pct = Math.min(100, Math.max(0, (seconds / totalSec) * 100));
    autoScrollTimelineToPlayhead(pct, { force: true });
  }
}

// --- Lead-In Preference (5-6-7-8 1 bar ahead, enabled by default) ---
function toggleLeadIn(forceState) {
  if (typeof forceState === 'boolean') {
    leadInEnabled = forceState;
  } else {
    leadInEnabled = !leadInEnabled;
  }

  try {
    localStorage.setItem(LEADIN_STORAGE_KEY, leadInEnabled ? '1' : '0');
  } catch (e) {
    console.warn('localStorage access failed:', e);
  }

  updateLeadInUI();
}

function updateLeadInUI() {
  if (leadInToggleBtn) {
    leadInToggleBtn.setAttribute('aria-pressed', String(Boolean(leadInEnabled)));
    if (leadInEnabled) {
      leadInToggleBtn.classList.add('active');
    } else {
      leadInToggleBtn.classList.remove('active');
    }
  }
}

function initLeadInPreference() {
  try {
    const saved = localStorage.getItem(LEADIN_STORAGE_KEY);
    leadInEnabled = (saved !== '0'); // default to TRUE unless explicitly turned off
  } catch (e) {
    leadInEnabled = true;
  }
  updateLeadInUI();
}

// --- Mirror Preference (Persisted in localStorage) ---
function toggleMirror(forceState) {
  if (typeof forceState === 'boolean') {
    isMirrored = forceState;
  } else {
    isMirrored = !isMirrored;
  }

  try {
    localStorage.setItem(MIRROR_STORAGE_KEY, isMirrored ? '1' : '0');
  } catch (e) {
    console.warn('localStorage access failed:', e);
  }

  const ytEl = document.getElementById('youtubePlayer');
  if (mirrorToggleBtn) mirrorToggleBtn.setAttribute('aria-pressed', String(Boolean(isMirrored)));
  if (mirrorStatusTag) mirrorStatusTag.setAttribute('aria-pressed', String(Boolean(isMirrored)));
  if (isMirrored) {
    if (videoWrapper) videoWrapper.classList.add('mirrored', 'is-mirrored');
    if (ytEl) ytEl.style.transform = 'scale(1.025) scaleX(-1)';
    if (mirrorToggleBtn) mirrorToggleBtn.classList.add('active');
    if (mirrorStatusTag) {
      mirrorStatusTag.classList.add('active');
      mirrorStatusTag.innerHTML = `${kcIcon('flip')} Mirror: ON`;
    }
  } else {
    if (videoWrapper) videoWrapper.classList.remove('mirrored', 'is-mirrored');
    if (ytEl) ytEl.style.transform = 'scale(1.025)';
    if (mirrorToggleBtn) mirrorToggleBtn.classList.remove('active');
    if (mirrorStatusTag) {
      mirrorStatusTag.classList.remove('active');
      mirrorStatusTag.innerHTML = `${kcIcon('flip')} Mirror: Off`;
    }
  }
}

function initMirrorPreference() {
  try {
    const saved = localStorage.getItem(MIRROR_STORAGE_KEY);
    toggleMirror(saved !== '0');
  } catch (e) {
    toggleMirror(true);
  }
}

// --- Browser History, Clean Slash URLs & Dynamic Page Title ---
const DEFAULT_DOC_TITLE = 'KChoreo – K-Pop Dance Practice Studio';

function getSongSlugFromMeta(songMeta) {
  if (!songMeta || !songMeta.id) return '';
  const aid = songMeta.artist_id || '';
  if (aid && songMeta.id.startsWith(`${aid}-`)) {
    return songMeta.id.slice(aid.length + 1);
  }
  return songMeta.id;
}

function resolveSongIdFromSlug(artistId, songSlug) {
  if (!artistId || !songSlug) return null;
  const combined = `${artistId}-${songSlug}`;
  if (catalogSongs[combined] || (catalog && catalog[combined])) return combined;
  if (CANONICAL_ALIASES[combined] && catalogSongs[CANONICAL_ALIASES[combined]]) {
    return CANONICAL_ALIASES[combined];
  }
  if (CANONICAL_ALIASES[songSlug]) {
    const mapped = CANONICAL_ALIASES[songSlug];
    if (catalogSongs[mapped] && catalogSongs[mapped].artist_id === artistId) return mapped;
  }
  const match = Object.values(catalogSongs).find(
    (s) => s.artist_id === artistId && getSongSlugFromMeta(s) === songSlug
  );
  return match ? match.id : null;
}

function buildHomeRouteUrl() {
  return KCHOREO_CLEAN_URLS ? '/' : window.location.pathname;
}

function buildSongRouteUrl(songId) {
  const canonicalId = CANONICAL_ALIASES[songId] || songId;
  const s = (catalogSongs && catalogSongs[canonicalId]) || (catalog && catalog[canonicalId]);
  if (KCHOREO_CLEAN_URLS && s && s.artist_id) {
    const slug = getSongSlugFromMeta(s);
    if (slug) return `/${encodeURIComponent(s.artist_id)}/${encodeURIComponent(slug)}/`;
  }
  return `?song=${encodeURIComponent(canonicalId)}`;
}

function buildArtistRouteUrl(artistId, choreoId = null) {
  if (!artistId) return buildHomeRouteUrl();
  if (KCHOREO_CLEAN_URLS) {
    const base = `/${encodeURIComponent(artistId)}/`;
    return choreoId ? `${base}?choreo=${encodeURIComponent(choreoId)}` : base;
  }
  const params = new URLSearchParams();
  params.set('artist', artistId);
  if (choreoId) params.set('choreo', choreoId);
  return `?${params.toString()}`;
}

function buildChoreoRouteUrl(choreoId) {
  if (!choreoId) return buildHomeRouteUrl();
  if (KCHOREO_CLEAN_URLS) {
    return `/choreographer/${encodeURIComponent(choreoId)}/`;
  }
  return `?choreo=${encodeURIComponent(choreoId)}`;
}

function navigateHistoryUrl(targetUrl, { replace = false } = {}) {
  if (!window.history || !window.history.pushState) return;
  const currentRel = window.location.pathname + window.location.search;
  const normalizedTarget = targetUrl.startsWith('?')
    ? `${window.location.pathname}${targetUrl}`
    : targetUrl;
  if (normalizedTarget === currentRel) return;
  try {
    if (replace) {
      window.history.replaceState({}, '', normalizedTarget);
    } else {
      window.history.pushState({}, '', normalizedTarget);
    }
  } catch (e) {}
}

function updateDocumentTitle() {
  if (currentViewMode === 'studio' && currentSongId && catalogSongs[currentSongId]) {
    document.title = `${catalogSongs[currentSongId].title} – KChoreo`;
    return;
  }
  if (currentViewMode === 'home') {
    if (homeChoreoFilter && choreographerById[homeChoreoFilter]) {
      document.title = `${choreographerById[homeChoreoFilter].name} – KChoreo`;
      return;
    }
    if (homeArtistFilter) {
      const aObj = catalogArtists.find((a) => a.id === homeArtistFilter);
      if (aObj) {
        document.title = `${aObj.name} – KChoreo`;
        return;
      }
    }
    if (homeActiveTab === 'favorites') {
      document.title = 'Favorites – KChoreo';
      return;
    }
  }
  document.title = DEFAULT_DOC_TITLE;
}

// --- View Mode Switching (Home Discovery vs Practice Studio) ---
function updateTopNavActiveState() {
  const onHome = currentViewMode === 'home' && homeActiveTab !== 'favorites';
  const onFavs = currentViewMode === 'home' && homeActiveTab === 'favorites';
  const onStudio = currentViewMode === 'studio';
  if (navHomeBtn) {
    navHomeBtn.classList.toggle('active', onHome);
    navHomeBtn.setAttribute('aria-pressed', String(onHome));
  }
  if (navFavoritesBtn) {
    navFavoritesBtn.classList.toggle('active', onFavs);
    navFavoritesBtn.setAttribute('aria-pressed', String(onFavs));
  }
  if (navStudioBtn) {
    navStudioBtn.classList.toggle('active', onStudio);
    navStudioBtn.setAttribute('aria-pressed', String(onStudio));
  }
  renderRecentViewedBar();
  renderStudioLeftFavs();
}

function showHomeView(updateHistory = true, targetTab = null) {
  currentViewMode = 'home';
  if (targetTab) {
    homeActiveTab = targetTab;
    homeArtistFilter = null;
    homeChoreoFilter = null;
    homeAgencyFilter = '';
    homeYearFilter = '';
    homeSearchQuery = '';
    if (homeSearchInput) homeSearchInput.value = '';
    if (homeSearchClear) homeSearchClear.classList.add('hidden');
    if (homeArtistFilterSelect) homeArtistFilterSelect.value = '';
    if (homeChoreoFilterSelect) homeChoreoFilterSelect.value = '';
    if (homeAgencyFilterEl) homeAgencyFilterEl.value = '';
    if (homeYearFilterEl) homeYearFilterEl.value = '';
    updateHomeTabButtons();
  }
  document.body.classList.add('is-home-view');
  document.body.classList.remove('is-studio-view');
  if (homeView) homeView.classList.remove('hidden');
  if (studioView) studioView.classList.add('hidden');
  updateTopNavActiveState();
  if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
    try {
      ytPlayer.pauseVideo();
    } catch (e) {
      // Ignore if player not ready
    }
  }
  if (updateHistory) {
    navigateHistoryUrl(buildHomeRouteUrl());
  }
  renderHomeView();
  updateDocumentTitle();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function showStudioView() {
  currentViewMode = 'studio';
  document.body.classList.remove('is-home-view');
  document.body.classList.add('is-studio-view');
  if (homeView) homeView.classList.add('hidden');
  if (studioView) studioView.classList.remove('hidden');
  updateTopNavActiveState();
  updateDocumentTitle();
  requestAnimationFrame(() => {
    renderTimeline();
    renderSeekBarTicks();
  });
}

async function openSongInStudio(songId, { updateUrl = true, replaceUrl = false } = {}) {
  showStudioView();
  await setSong(songId, { updateUrl, replaceUrl });
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// --- Song Catalog & Initialization ---
async function loadCatalog() {
  try {
    const [res, choreoRes] = await Promise.all([
      fetch(withAssetVersion('catalog.json')),
      fetch(withAssetVersion('choreographers.json')).catch(() => null)
    ]);
    catalog = await res.json();

    if (choreoRes && choreoRes.ok) {
      try {
        const cJson = await choreoRes.json();
        catalogChoreographers = Array.isArray(cJson) ? cJson : (cJson.choreographers || []);
        choreographerById = {};
        choreographerByName = {};
        catalogChoreographers.forEach((ch) => {
          if (!ch || !ch.id) return;
          ch.image = shrinkWikimediaThumb(ch.image, 120);
          choreographerById[ch.id] = ch;
          if (ch.name) choreographerByName[ch.name.trim().toLowerCase()] = ch;
          (ch.aliases || []).forEach((al) => {
            if (al && typeof al === 'string') {
              const k = al.trim().toLowerCase();
              if (!choreographerByName[k]) choreographerByName[k] = ch;
            }
          });
        });
      } catch (e) {
        console.warn('Could not parse choreographers.json:', e);
      }
    }

    if (catalog.artists && catalog.songs) {
      const rawSongs = catalog.songs;
      catalogSongs = {};
      Object.entries(rawSongs).forEach(([id, s]) => {
        if (s && s.has_sync_data) {
          catalogSongs[id] = s;
        }
      });

      const syncedByArtist = {};
      Object.values(catalogSongs).forEach((s) => {
        const aid = s.artist_id || '';
        if (!syncedByArtist[aid]) syncedByArtist[aid] = [];
        syncedByArtist[aid].push(s);
      });

      catalogArtists = catalog.artists
        .map((a) => {
          const syncedList = syncedByArtist[a.id] || [];
          return {
            ...a,
            image: shrinkWikimediaThumb(a.image, 120),
            song_count: syncedList.length,
            songs: syncedList.map((s) => s.id),
          };
        })
        .filter((a) => a.song_count > 0);
    } else {
      catalogSongs = {};
      Object.entries(catalog || {}).forEach(([id, s]) => {
        if (s && s.has_sync_data) {
          catalogSongs[id] = s;
        }
      });
      catalogArtists = [];
    }

    const allSongsArr = Object.values(catalogSongs);
    const homeSongsArr = allSongsArr.filter((s) => !s.is_nonstandard_video);
    const homeArtistIds = new Set(homeSongsArr.map((s) => s.artist_id));
    if (!catalogArtists.some((a) => a.id === selectedArtistId) && catalogArtists.length > 0) {
      selectedArtistId = catalogArtists[0].id;
    }
    if (pickerCatalogStats) {
      pickerCatalogStats.textContent = `${catalogArtists.length} Artists • ${allSongsArr.length} Choreos`;
    }
    if (homeStatChoreos) homeStatChoreos.textContent = homeSongsArr.length.toLocaleString();
    if (homeStatArtists) homeStatArtists.textContent = homeArtistIds.size.toLocaleString();
    if (homeSearchInput) {
      homeSearchInput.placeholder = `Search ${homeSongsArr.length.toLocaleString()} choreos, ${homeArtistIds.size.toLocaleString()} artists, acronyms (tw tif, skz god), or choreographers...`;
    }

    // Populate legacy select element options for fallback
    if (songSelect) {
      songSelect.innerHTML = '';
      allSongsArr.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        const dateStr = formatSongReleaseDate(s);
        opt.textContent = `${s.artist} — ${s.title}${dateStr ? ` (${dateStr})` : ''}`;
        songSelect.appendChild(opt);
      });
    }

    populateHomeFacetDropdowns();

    // Initialize KChoreo Controls
    initThemeToggle();
    initPlatformShortcutsUI();
    initRecentViewed();
    initFavorites();
    initBackupControls();
    initCreditsDialog();
    initShortcutsDialog();
    initChoreoPicker();
    initHomeViewControls();
    initHomeCarousels();
    initHomeAutocomplete();
    initStudioHeaderControls();
    initStudioVersionAndErrorControls();
    initStudioFixWizard();

    const applyRouteFromUrl = async (isInitial = false) => {
      const urlParams = new URLSearchParams(window.location.search);
      let paramSong = urlParams.get('song');
      const paramArtist = urlParams.get('artist');
      const paramChoreo = urlParams.get('choreo');
      if (paramSong && CANONICAL_ALIASES[paramSong]) paramSong = CANONICAL_ALIASES[paramSong];

      // Parse clean slash URL pathname (/<artist>/<song>/, /<artist>/, /choreographer/<id>/)
      let pathSong = null;
      let pathArtist = null;
      let pathChoreo = null;
      const rawSegments = window.location.pathname
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .filter((seg) => seg && seg.toLowerCase() !== 'index.html')
        .map((seg) => {
          try {
            return decodeURIComponent(seg);
          } catch (e) {
            return seg;
          }
        });

      if (rawSegments.length >= 2 && rawSegments[0] === 'choreographer') {
        pathChoreo = rawSegments[1];
      } else if (rawSegments.length >= 2) {
        pathSong = resolveSongIdFromSlug(rawSegments[0], rawSegments[1]);
      } else if (rawSegments.length === 1) {
        const seg = rawSegments[0];
        if (catalogArtists.some((a) => a.id === seg)) {
          pathArtist = seg;
        } else if (CANONICAL_ALIASES[seg]) {
          pathSong = CANONICAL_ALIASES[seg];
        } else if (catalogSongs[seg]) {
          pathSong = seg;
        }
      }

      // Fallback to pre-rendered route hint on initial load (e.g. file:// preview)
      if (isInitial && !paramSong && !paramArtist && !paramChoreo && !pathSong && !pathArtist && !pathChoreo) {
        const bootRoute = window.__KCHOREO_ROUTE__;
        if (bootRoute && typeof bootRoute === 'object') {
          if (bootRoute.type === 'song' && bootRoute.id) pathSong = bootRoute.id;
          else if (bootRoute.type === 'artist' && bootRoute.id) pathArtist = bootRoute.id;
          else if (bootRoute.type === 'choreographer' && bootRoute.id) pathChoreo = bootRoute.id;
        }
      }

      const resolvedSong = paramSong || pathSong;
      const resolvedArtist = paramArtist || pathArtist;
      const resolvedChoreo = paramChoreo || pathChoreo;

      if (resolvedSong && (catalogSongs[resolvedSong] || catalog[resolvedSong])) {
        currentSongId = resolvedSong;
        showStudioView();
        const shouldCanonicalize = isInitial && (Boolean(paramSong) || KCHOREO_CLEAN_URLS);
        await setSong(currentSongId, { updateUrl: shouldCanonicalize, replaceUrl: true });
      } else if (
        resolvedArtist &&
        catalogArtists.some((a) => a.id === resolvedArtist) &&
        resolvedChoreo &&
        choreographerById[resolvedChoreo]
      ) {
        homeArtistFilter = resolvedArtist;
        homeChoreoFilter = resolvedChoreo;
        homeActiveTab = 'discover';
        updateHomeTabButtons();
        showHomeView(false);
        if (isInitial && KCHOREO_CLEAN_URLS && paramArtist) {
          navigateHistoryUrl(buildArtistRouteUrl(resolvedArtist, resolvedChoreo), { replace: true });
        }
      } else if (resolvedChoreo && choreographerById[resolvedChoreo]) {
        selectChoreographerOnHome(resolvedChoreo, false);
        if (isInitial && KCHOREO_CLEAN_URLS && paramChoreo) {
          navigateHistoryUrl(buildChoreoRouteUrl(resolvedChoreo), { replace: true });
        }
      } else if (resolvedArtist && catalogArtists.some((a) => a.id === resolvedArtist)) {
        selectArtistOnHome(resolvedArtist, false);
        if (isInitial && KCHOREO_CLEAN_URLS && paramArtist) {
          navigateHistoryUrl(buildArtistRouteUrl(resolvedArtist), { replace: true });
        }
      } else {
        if (isInitial) {
          currentSongId = null;
          updatePickerTriggerDisplay(null);
        }
        homeArtistFilter = null;
        homeChoreoFilter = null;
        showHomeView(false);
      }
    };

    window.addEventListener('popstate', () => {
      applyRouteFromUrl(false);
    });

    await applyRouteFromUrl(true);
  } catch (err) {
    console.error('Failed to load catalog:', err);
  }
}

async function setSong(songId, options = {}) {
  const { updateUrl = true, replaceUrl = false } = options;
  let songMeta = null;
  if (catalogSongs && catalogSongs[songId]) {
    songMeta = catalogSongs[songId];
  } else if (catalog && catalog[songId]) {
    songMeta = catalog[songId];
  } else if (CANONICAL_ALIASES[songId] && catalogSongs[CANONICAL_ALIASES[songId]]) {
    songId = CANONICAL_ALIASES[songId];
    songMeta = catalogSongs[songId];
  }

  if (!songMeta) return;
  currentSongId = songId;
  selectedArtistId = songMeta.artist_id || selectedArtistId;
  activeVideoVersionIdx = 0;
  activeVideoYoutubeId = songMeta.youtube_id || '';
  hideVideoErrorOverlay();

  // Update legacy select
  if (songSelect) songSelect.value = songId;

  // Update Header Picker Trigger Display, Version Switcher, Choreographer Credits, Sources, Inline Notes & Left Rail
  updatePickerTriggerDisplay(songMeta);
  renderStudioVersionSelector(songMeta);
  updateHeaderChoreoCredits(songMeta);
  renderStudioInlineNotesPanel();
  recordRecentlyViewed(songMeta.id);
  renderStudioLeftFavs();
  updateDocumentTitle();

  // Update URL history without reload when requested
  if (updateUrl) {
    navigateHistoryUrl(buildSongRouteUrl(songId), { replace: replaceUrl });
  }

  // Load sync data (either precomputed in memory, in songs/{id}.json, or generate interactive fallback)
  if ((songMeta.beats && songMeta.beats.length > 0 && songMeta.major_markers) || songMeta.beat_grid) {
    rawCurrentSongData = hydrateSongData(deepCloneJson(songMeta));
  } else {
    try {
      const res = await fetch(withAssetVersion(`songs/${songMeta.id}.json`));
      if (res.ok) {
        const fetched = hydrateSongData(await res.json());
        songMeta.beats = fetched.beats;
        songMeta.beat_grid = fetched.beat_grid;
        songMeta.major_markers = fetched.major_markers;
        songMeta.minor_markers = fetched.minor_markers;
        songMeta.metadata = fetched.metadata;
        songMeta.has_sync_data = true;
        rawCurrentSongData = hydrateSongData(deepCloneJson(fetched));
      } else {
        rawCurrentSongData = createFallbackSongData(songMeta);
      }
    } catch (e) {
      console.warn(`Sync package for ${songMeta.id} not found, generating interactive practice grid:`, e);
      rawCurrentSongData = createFallbackSongData(songMeta);
    }
  }

  currentSongData = buildEffectiveSongData(songMeta.id, rawCurrentSongData);
  setupSongData();
  resetFixWizardForSong();
  renderFixWizard();

  if (isYtReady && ytPlayer) {
    const ytId = songMeta.youtube_id || (currentSongData.metadata && currentSongData.metadata.youtube_id);
    activeVideoYoutubeId = ytId || '';
    if (ytId) {
      ytPlayer.cueVideoById(ytId);
      disableCaptions();
      if (playPauseIcon) playPauseIcon.textContent = '▶';
    }
  }

  // Refresh picker list so active item glows
  renderPickerSongs();
}

function updatePickerTriggerDisplay(songMeta) {
  if (!songMeta) {
    if (pickerArtistSub) {
      pickerArtistSub.textContent = 'SELECT CHOREO';
      pickerArtistSub.classList.add('is-placeholder');
    }
    if (pickerSongTitle) {
      pickerSongTitle.innerHTML = 'Click to browse choreos… <span class="picker-year-tag" id="pickerSongYear"></span>';
    }
    if (pickerArtistImg) {
      pickerArtistImg.removeAttribute('src');
      pickerArtistImg.style.display = 'none';
    }
    if (pickerArtistInitial) {
      pickerArtistInitial.textContent = '♫';
      pickerArtistInitial.style.display = 'flex';
    }
    return;
  }

  if (pickerArtistSub) {
    const korSpan = songMeta.artist_korean
      ? `<span class="picker-artist-kor">· ${escapeHtml(songMeta.artist_korean)}</span>`
      : '';
    pickerArtistSub.innerHTML = `${escapeHtml(songMeta.artist)}${korSpan}`;
    pickerArtistSub.classList.remove('is-placeholder');
  }
  if (pickerSongTitle) {
    const dateStr = formatSongReleaseDate(songMeta);
    const yearSpan = dateStr ? `<span class="picker-year-tag">${escapeHtml(dateStr)}</span>` : '';
    pickerSongTitle.innerHTML = `${escapeHtml(songMeta.title)} ${yearSpan}`;
  }

  // Find artist image
  const artistObj = catalogArtists.find((a) => a.id === songMeta.artist_id);
  const imgUrl = (artistObj && artistObj.image) || null;

  if (pickerArtistImg && pickerArtistInitial) {
    if (imgUrl) {
      pickerArtistImg.src = imgUrl;
      pickerArtistImg.style.display = 'block';
      pickerArtistInitial.style.display = 'none';
      pickerArtistImg.onerror = () => {
        pickerArtistImg.style.display = 'none';
        pickerArtistInitial.style.display = 'flex';
      };
    } else {
      pickerArtistImg.style.display = 'none';
      pickerArtistInitial.style.display = 'flex';
    }
    const initials = (songMeta.artist || 'K').substring(0, 2).toUpperCase();
    pickerArtistInitial.textContent = initials;
  }
}

// Interactive Fallback Grid for Songs Awaiting Full Analysis Pipeline
function createFallbackSongData(songMeta) {
  const bpm = songMeta.bpm || 120.0;
  const beatSec = 60.0 / bpm;
  const durSec = (songMeta.duration_ms ? songMeta.duration_ms / 1000 : 210);
  const totalBeats = Math.max(64, Math.floor(durSec / beatSec));

  const major_markers = [
    {
      id: 'intro',
      name: 'Intro',
      type: 'intro',
      song_start_ms: 0,
      song_end_ms: Math.round(16 * beatSec * 1000),
      dance_start_ms: 0,
      dance_end_ms: Math.round(16 * beatSec * 1000),
      first_bar: 0,
      last_bar: 3,
      num_bars: 4
    },
    {
      id: 'routine',
      name: 'Choreography Routine',
      type: 'verse',
      song_start_ms: Math.round(16 * beatSec * 1000),
      song_end_ms: Math.round((totalBeats - 16) * beatSec * 1000),
      dance_start_ms: Math.round(16 * beatSec * 1000),
      dance_end_ms: Math.round((totalBeats - 16) * beatSec * 1000),
      first_bar: 4,
      last_bar: Math.floor(totalBeats / 4) - 4,
      num_bars: Math.floor((totalBeats - 32) / 4)
    },
    {
      id: 'outro',
      name: 'Outro',
      type: 'outro',
      song_start_ms: Math.round((totalBeats - 16) * beatSec * 1000),
      song_end_ms: Math.round(durSec * 1000),
      dance_start_ms: Math.round((totalBeats - 16) * beatSec * 1000),
      dance_end_ms: Math.round(durSec * 1000),
      first_bar: Math.floor(totalBeats / 4) - 4,
      last_bar: Math.floor(totalBeats / 4),
      num_bars: 4
    }
  ];

  const beats = [];
  const minor_markers = [];
  for (let i = 0; i < totalBeats; i++) {
    const tMs = Math.round(i * beatSec * 1000);
    const count = (i % 8) + 1;
    const isDownbeat = (count === 1);
    const bObj = {
      beat_idx: i,
      dance_ms: tMs,
      song_ms: tMs,
      count: count,
      is_downbeat: isDownbeat,
      is_bar_downbeat: (count === 1 || count === 5),
      is_half_measure: false,
      section_name: i < 16 ? 'Intro' : (i >= totalBeats - 16 ? 'Outro' : 'Choreography Routine'),
      section_type: i < 16 ? 'intro' : (i >= totalBeats - 16 ? 'outro' : 'verse'),
      warn_phase_shift: false,
      transition_cue: null
    };
    beats.push(bObj);
    minor_markers.push(bObj);
  }

  return {
    metadata: {
      title: songMeta.title,
      artist: songMeta.artist,
      duration_ms: Math.round(durSec * 1000),
      dance_duration_ms: Math.round(durSec * 1000),
      bpm: bpm,
      time_signature: '4/4',
      time_signature_meter: 4.0,
      delay_ms: 0,
      youtube_id: songMeta.youtube_id
    },
    major_markers: major_markers,
    minor_markers: minor_markers,
    beats: beats
  };
}

// --- Two-Pane Choreo Picker Interactive Logic ---
let pickerKeyboardActive = false;
let mobilePickerStep = 'artists'; // 'artists' | 'songs'

function syncMobilePickerStepUI({ moveFocus = false } = {}) {
  if (!choreoPickerDropdown) return;
  const mobile = isMobileViewport();
  if (!mobile) {
    choreoPickerDropdown.classList.remove('mobile-step-artists', 'mobile-step-songs');
    if (pickerArtistsList) pickerArtistsList.inert = false;
    if (pickerSongsColumn) pickerSongsColumn.inert = false;
    return;
  }

  const effectiveStep = currentPickerQuery ? 'songs' : mobilePickerStep;
  const onArtists = effectiveStep === 'artists';
  choreoPickerDropdown.classList.toggle('mobile-step-artists', onArtists);
  choreoPickerDropdown.classList.toggle('mobile-step-songs', !onArtists);
  if (pickerArtistsList) pickerArtistsList.inert = !onArtists;
  if (pickerSongsColumn) pickerSongsColumn.inert = onArtists;

  if (pickerMobileBackText) {
    pickerMobileBackText.textContent = currentPickerQuery ? 'All Artists' : 'Artists';
  }
  if (pickerMobileStepLabel) {
    if (currentPickerQuery) {
      pickerMobileStepLabel.textContent = 'Search Results';
    } else {
      const aObj = catalogArtists.find((a) => a.id === selectedArtistId);
      pickerMobileStepLabel.textContent = aObj
        ? `${aObj.name}${aObj.korean_name ? ` · ${aObj.korean_name}` : ''}`
        : 'Songs';
    }
  }

  if (moveFocus) {
    requestAnimationFrame(() => {
      if (!onArtists) {
        if (pickerMobileBackBtn && document.activeElement !== pickerSearchInput) {
          pickerMobileBackBtn.focus({ preventScroll: true });
        }
      } else if (pickerArtistsList) {
        const selEl = pickerArtistsList.querySelector('.picker-artist-item.is-selected') || pickerArtistsList.querySelector('.picker-artist-item');
        if (selEl) {
          selEl.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
      }
    });
  }
}

function initChoreoPicker() {
  if (!choreoPickerBtn || !choreoPickerDropdown) return;

  // Idiomatic click-to-toggle (never auto-pops on hover so manual clicks never accidentally close it)
  choreoPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleChoreoPicker();
  });

  // Prevent dropdown clicks from bubbling
  choreoPickerDropdown.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  if (pickerMobileCloseBtn) {
    pickerMobileCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeChoreoPicker();
    });
  }

  if (pickerMobileBackBtn) {
    pickerMobileBackBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (currentPickerQuery) {
        currentPickerQuery = '';
        if (pickerSearchInput) pickerSearchInput.value = '';
        if (pickerSearchClear) pickerSearchClear.classList.add('hidden');
        renderPickerArtists();
        renderPickerSongs();
      }
      mobilePickerStep = 'artists';
      syncMobilePickerStepUI({ moveFocus: true });
    });
  }

  // Search input handler
  if (pickerSearchInput) {
    pickerSearchInput.addEventListener('input', (e) => {
      handlePickerSearch(e.target.value);
    });
  }

  if (pickerSearchClear) {
    pickerSearchClear.addEventListener('click', () => {
      if (pickerSearchInput) {
        pickerSearchInput.value = '';
        handlePickerSearch('');
        if (!isMobileViewport()) {
          pickerSearchInput.focus();
        }
      }
    });
  }

  // Click outside listener
  document.addEventListener('click', (e) => {
    if (isPickerOpen && choreoPickerContainer && !choreoPickerContainer.contains(e.target)) {
      closeChoreoPicker();
    }
  });

  // Keep mobile picker & timeline responsive across viewport/orientation changes
  let mobileResizeTimer = null;
  window.addEventListener('resize', () => {
    if (mobileResizeTimer) clearTimeout(mobileResizeTimer);
    mobileResizeTimer = setTimeout(() => {
      if (isPickerOpen) {
        document.body.classList.toggle('is-mobile-picker-open', isMobileViewport());
        syncMobilePickerStepUI();
      }
      syncTimelineMobileTrackWidth();
      syncStudioWorkspaceRailClasses();
    }, 120);
  });

  // Initial render of artists and songs
  renderPickerArtists();
  renderPickerSongs();
  initTimelineScrollControl();
}

function toggleChoreoPicker(forceState) {
  if (typeof forceState === 'boolean') {
    if (forceState) openChoreoPicker();
    else closeChoreoPicker();
  } else {
    if (isPickerOpen) closeChoreoPicker();
    else openChoreoPicker();
  }
}

function openChoreoPicker(focusSearch = true) {
  if (!choreoPickerDropdown) return;
  isPickerOpen = true;
  pickerKeyboardActive = false;
  pickerFocusColumn = currentPickerQuery ? 'songs' : 'artists';
  pickerFocusedIndex = -1;
  mobilePickerStep = currentPickerQuery ? 'songs' : 'artists';
  choreoPickerDropdown.classList.remove('hidden');
  document.body.classList.add('is-picker-open');
  if (choreoPickerBtn) choreoPickerBtn.setAttribute('aria-expanded', 'true');
  document.body.classList.toggle('is-mobile-picker-open', isMobileViewport());
  renderPickerArtists();
  renderPickerSongs();
  syncMobilePickerStepUI();
  if (isMobileViewport()) {
    requestAnimationFrame(() => {
      if (pickerArtistsList && mobilePickerStep === 'artists') {
        const selEl = pickerArtistsList.querySelector('.picker-artist-item.is-selected');
        if (selEl) selEl.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    });
  } else if (focusSearch && pickerSearchInput) {
    requestAnimationFrame(() => {
      pickerSearchInput.focus();
      if (pickerSearchInput.value) pickerSearchInput.select();
    });
  }
}

function closeChoreoPicker() {
  if (!choreoPickerDropdown) return;
  isPickerOpen = false;
  pickerKeyboardActive = false;
  choreoPickerDropdown.classList.add('hidden');
  document.body.classList.remove('is-picker-open', 'is-mobile-picker-open');
  if (pickerArtistsList) pickerArtistsList.inert = false;
  if (pickerSongsColumn) pickerSongsColumn.inert = false;
  if (choreoPickerBtn) choreoPickerBtn.setAttribute('aria-expanded', 'false');
}

function handlePickerSearch(query) {
  currentPickerQuery = (query || '').trim();
  pickerKeyboardActive = false;
  pickerFocusColumn = currentPickerQuery ? 'songs' : 'artists';
  pickerFocusedIndex = currentPickerQuery ? 0 : -1;
  if (isMobileViewport()) {
    mobilePickerStep = currentPickerQuery ? 'songs' : 'artists';
  }
  if (pickerSearchClear) {
    if (currentPickerQuery) pickerSearchClear.classList.remove('hidden');
    else pickerSearchClear.classList.add('hidden');
  }
  renderPickerArtists();
  renderPickerSongs();
  syncMobilePickerStepUI();
}

function getFilteredSongsList() {
  let songs = Object.values(catalogSongs);

  if (currentPickerQuery) {
    songs = songs.filter((s) => matchesLiberalSearch(s, currentPickerQuery));
  }

  return songs;
}

function updatePickerKeyboardFocusClasses() {
  if (!pickerArtistsList || !pickerSongsList) return;
  const artistItems = Array.from(pickerArtistsList.querySelectorAll('.picker-artist-item'));
  const songCards = Array.from(pickerSongsList.querySelectorAll('.picker-song-card'));

  artistItems.forEach((el, idx) => {
    const active = pickerKeyboardActive && pickerFocusColumn === 'artists' && idx === pickerFocusedIndex;
    el.classList.toggle('is-keyboard-focused', active);
    if (active) el.scrollIntoView({ block: 'nearest' });
  });

  songCards.forEach((el, idx) => {
    const active = pickerKeyboardActive && pickerFocusColumn === 'songs' && idx === pickerFocusedIndex;
    el.classList.toggle('is-keyboard-focused', active);
    if (active) el.scrollIntoView({ block: 'nearest' });
  });
}

function navigateChoreoPicker(key) {
  if (!isPickerOpen || !pickerArtistsList || !pickerSongsList) return false;
  const artistItems = Array.from(pickerArtistsList.querySelectorAll('.picker-artist-item'));
  const songCards = Array.from(pickerSongsList.querySelectorAll('.picker-song-card'));

  if (currentPickerQuery) {
    pickerFocusColumn = 'songs';
  }

  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const delta = key === 'ArrowDown' ? 1 : -1;
    if (pickerFocusColumn === 'artists' && !currentPickerQuery) {
      if (artistItems.length === 0) return true;
      let curIdx = pickerKeyboardActive ? pickerFocusedIndex : artistItems.findIndex((el) => el.dataset.artistId === selectedArtistId);
      if (curIdx < 0) curIdx = 0;
      const nextIdx = Math.max(0, Math.min(artistItems.length - 1, curIdx + delta));
      const nextArtistId = artistItems[nextIdx].dataset.artistId;
      pickerKeyboardActive = true;
      pickerFocusedIndex = nextIdx;
      if (nextArtistId && nextArtistId !== selectedArtistId) {
        selectedArtistId = nextArtistId;
        renderPickerArtists();
        renderPickerSongs();
      } else {
        updatePickerKeyboardFocusClasses();
      }
      return true;
    } else {
      if (songCards.length === 0) return true;
      let curIdx = pickerKeyboardActive ? pickerFocusedIndex : songCards.findIndex((el) => el.classList.contains('is-current'));
      let nextIdx;
      if (!pickerKeyboardActive && curIdx < 0) {
        nextIdx = delta > 0 ? 0 : songCards.length - 1;
      } else {
        if (curIdx < 0) curIdx = 0;
        nextIdx = Math.max(0, Math.min(songCards.length - 1, curIdx + delta));
      }
      pickerKeyboardActive = true;
      pickerFocusColumn = 'songs';
      pickerFocusedIndex = nextIdx;
      updatePickerKeyboardFocusClasses();
      return true;
    }
  }

  if (key === 'ArrowRight') {
    if (songCards.length === 0) return false;
    pickerFocusColumn = 'songs';
    pickerKeyboardActive = true;
    const currentIdx = songCards.findIndex((el) => el.classList.contains('is-current'));
    pickerFocusedIndex = currentIdx >= 0 ? currentIdx : 0;
    updatePickerKeyboardFocusClasses();
    return true;
  }

  if (key === 'ArrowLeft') {
    if (currentPickerQuery || artistItems.length === 0) return false;
    pickerFocusColumn = 'artists';
    pickerKeyboardActive = true;
    const selIdx = artistItems.findIndex((el) => el.dataset.artistId === selectedArtistId);
    pickerFocusedIndex = selIdx >= 0 ? selIdx : 0;
    updatePickerKeyboardFocusClasses();
    return true;
  }

  if (key === 'Enter') {
    if (pickerFocusColumn === 'songs' || currentPickerQuery) {
      const targetCard =
        (pickerFocusedIndex >= 0 && songCards[pickerFocusedIndex]) ||
        songCards.find((el) => el.classList.contains('is-keyboard-focused')) ||
        songCards[0];
      if (targetCard && targetCard.dataset.songId) {
        openSongInStudio(targetCard.dataset.songId);
        closeChoreoPicker();
        return true;
      }
    } else if (pickerFocusColumn === 'artists') {
      if (songCards.length > 0) {
        pickerFocusColumn = 'songs';
        pickerKeyboardActive = true;
        pickerFocusedIndex = 0;
        updatePickerKeyboardFocusClasses();
        return true;
      }
    }
  }

  return false;
}

function renderPickerArtists() {
  if (!pickerArtistsList) return;
  pickerArtistsList.innerHTML = '';

  const filteredSongs = getFilteredSongsList();
  const availableArtistIds = new Set(filteredSongs.map((s) => s.artist_id));

  const matchingArtists = catalogArtists.filter((a) => availableArtistIds.has(a.id));

  if (matchingArtists.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'picker-empty-state';
    empty.textContent = 'No artists match filter';
    pickerArtistsList.appendChild(empty);
    return;
  }

  // If selectedArtistId is not in matching, pick the first matching artist
  if (!availableArtistIds.has(selectedArtistId) && matchingArtists.length > 0) {
    selectedArtistId = matchingArtists[0].id;
  }

  matchingArtists.forEach((a, idx) => {
    const countInFilter = filteredSongs.filter((s) => s.artist_id === a.id).length;
    const item = document.createElement('div');
    const isKbFocus = pickerKeyboardActive && pickerFocusColumn === 'artists' && idx === pickerFocusedIndex;
    item.className = `picker-artist-item ${a.id === selectedArtistId ? 'is-selected' : ''} ${isKbFocus ? 'is-keyboard-focused' : ''}`.trim();
    item.dataset.artistId = a.id;

    // Avatar image or monogram
    let avatarHtml = '';
    if (a.image) {
      avatarHtml = `<img src="${a.image}" class="picker-artist-thumb" alt="${escapeHtml(a.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="picker-artist-monogram" style="display:none;">${escapeHtml(a.name.substring(0, 2).toUpperCase())}</div>`;
    } else {
      avatarHtml = `<div class="picker-artist-monogram">${escapeHtml(a.name.substring(0, 2).toUpperCase())}</div>`;
    }

    item.innerHTML = `
      ${avatarHtml}
      <div class="picker-artist-meta">
        <div class="picker-artist-name-row">
          <span class="picker-artist-name">${escapeHtml(a.name)}</span>
          ${a.korean_name ? `<span class="picker-artist-korean">${escapeHtml(a.korean_name)}</span>` : ''}
        </div>
        <div class="picker-artist-subrow">
          <span class="picker-artist-agency">${escapeHtml(a.agency || 'K-Pop')}</span>
        </div>
      </div>
      <span class="picker-artist-badge">${countInFilter}</span>
      <span class="picker-artist-chevron" aria-hidden="true">›</span>
    `;

    // Click selects artist (and on mobile drills into that artist's songs step)
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      pickerKeyboardActive = false;
      pickerFocusColumn = 'artists';
      pickerFocusedIndex = idx;
      selectedArtistId = a.id;
      renderPickerArtists();
      renderPickerSongs();
      if (isMobileViewport()) {
        mobilePickerStep = 'songs';
        if (pickerSongsList) pickerSongsList.scrollTop = 0;
        syncMobilePickerStepUI({ moveFocus: true });
      }
    });

    // Hover previews artist's songs on desktop when not actively searching
    item.addEventListener('mouseenter', () => {
      if (!currentPickerQuery && !isMobileViewport()) {
        pickerKeyboardActive = false;
        selectedArtistId = a.id;
        renderPickerArtists();
        renderPickerSongs();
      }
    });

    pickerArtistsList.appendChild(item);
    if (isKbFocus) {
      item.scrollIntoView({ block: 'nearest' });
    }
  });
}

function renderPickerSongs() {
  if (!pickerSongsList) return;
  pickerSongsList.innerHTML = '';

  const filteredSongs = getFilteredSongsList();

  let displaySongs = [];
  if (currentPickerQuery) {
    displaySongs = [...filteredSongs];
  } else {
    displaySongs = filteredSongs.filter((s) => s.artist_id === selectedArtistId);
  }

  // Update right header banner with sort control
  if (pickerSongsHeader) {
    const artistObj = catalogArtists.find((a) => a.id === selectedArtistId);
    const sortSelectHtml = `
      <select id="pickerSongsSortSelect" class="picker-songs-sort-select" aria-label="Sort songs">
        <option value="popular"${pickerSongSort === 'popular' ? ' selected' : ''}>🔥 Daily Popularity</option>
        <option value="newest"${pickerSongSort === 'newest' ? ' selected' : ''}>📅 Recency</option>
      </select>
    `;
    if (artistObj && !currentPickerQuery) {
      pickerSongsHeader.innerHTML = `
        <div class="picker-songs-banner">
          ${artistObj.image ? `<img src="${artistObj.image}" class="picker-banner-thumb" alt="" />` : ''}
          <span class="picker-banner-name">${escapeHtml(artistObj.name)}</span>
          ${artistObj.agency ? `<span class="picker-banner-agency">(${escapeHtml(artistObj.agency)})</span>` : ''}
        </div>
        <div class="picker-songs-header-right">
          ${sortSelectHtml}
          <span class="picker-artist-badge">${displaySongs.length} songs</span>
        </div>
      `;
    } else {
      pickerSongsHeader.innerHTML = `
        <div class="picker-songs-banner">
          <span class="picker-banner-name">Search Results</span>
        </div>
        <div class="picker-songs-header-right">
          ${sortSelectHtml}
          <span class="picker-artist-badge">${displaySongs.length} matches</span>
        </div>
      `;
    }

    const sortSelect = document.getElementById('pickerSongsSortSelect');
    if (sortSelect) {
      sortSelect.addEventListener('click', (e) => e.stopPropagation());
      sortSelect.addEventListener('change', (e) => {
        e.stopPropagation();
        pickerSongSort = e.target.value === 'newest' ? 'newest' : 'popular';
        try {
          localStorage.setItem(PICKER_SONG_SORT_STORAGE_KEY, pickerSongSort);
        } catch (err) {
          // ignore storage errors
        }
        pickerFocusedIndex = 0;
        renderPickerSongs();
      });
    }
  }

  if (displaySongs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'picker-empty-state';
    empty.innerHTML = `<span>🔍 No choreographies found</span><small>Try another keyword or release date.</small>`;
    pickerSongsList.appendChild(empty);
    return;
  }

  if (currentPickerQuery) {
    displaySongs.sort(
      (a, b) =>
        scoreLiberalSearchMatch(b, currentPickerQuery) - scoreLiberalSearchMatch(a, currentPickerQuery) ||
        (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
        (a.title || '').localeCompare(b.title || '')
    );
  } else if (pickerSongSort === 'newest') {
    displaySongs.sort(
      (a, b) =>
        getSongReleaseDateKey(b).localeCompare(getSongReleaseDateKey(a)) ||
        (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
        (a.title || '').localeCompare(b.title || '')
    );
  } else {
    displaySongs.sort(
      (a, b) =>
        (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
        getSongReleaseDateKey(b).localeCompare(getSongReleaseDateKey(a)) ||
        (a.title || '').localeCompare(b.title || '')
    );
  }

  displaySongs.forEach((s, idx) => {
    const card = document.createElement('div');
    const isCurrent = (s.id === currentSongId || CANONICAL_ALIASES[currentSongId] === s.id);
    const isKbFocus = pickerKeyboardActive && pickerFocusColumn === 'songs' && idx === pickerFocusedIndex;
    const isFav = isSongFavorited(s.id);
    card.className = `picker-song-card ${isCurrent ? 'is-current' : ''} ${isKbFocus ? 'is-keyboard-focused' : ''}`.trim();
    card.dataset.songId = s.id;

    const choreoNames = (s.choreographers || []).filter((n) => n && n !== 'Unknown').slice(0, 3).join(', ');
    const choreoText = choreoNames ? `🕺 ${escapeHtml(choreoNames)}` : '';
    const releaseStr = formatSongReleaseDate(s);
    const thumbChain = getYoutubeThumbChain(s, 'compact');
    const thumbUrl = thumbChain[0] || '';

    card.innerHTML = `
      ${thumbUrl ? `
        <div class="picker-song-thumb-wrap">
          <img class="picker-song-thumb" src="${thumbUrl}" alt="${escapeHtml(s.title)}" loading="lazy" decoding="async" />
        </div>
      ` : ''}
      <div class="picker-song-main">
        <div class="picker-song-title-row">
          <span class="picker-song-title">${currentPickerQuery ? `<small style="color:var(--text-secondary); font-size:11.5px; font-weight:700;">${escapeHtml(s.artist)} — </small>` : ''}${escapeHtml(s.title)}</span>
          <div class="picker-song-badges-right">
            ${releaseStr ? `<span class="picker-song-year">${escapeHtml(releaseStr)}</span>` : ''}
            <button type="button" class="picker-fav-btn ${isFav ? 'is-favorited' : ''}" data-song-id="${escapeHtml(s.id)}" title="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}" aria-pressed="${isFav}">${isFav ? '★' : '☆'}</button>
          </div>
        </div>
        <div class="picker-song-detail-row">
          ${choreoText ? `<span class="picker-choreographer-tag">${choreoText}</span>` : ''}
          <span class="picker-video-type-tag">${escapeHtml(s.video_type || 'Dance Practice')}</span>
        </div>
      </div>
    `;
    applyThumbFallbackHandlers(card.querySelector('.picker-song-thumb'), thumbChain);

    const favBtn = card.querySelector('.picker-fav-btn');
    if (favBtn) {
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(s.id);
      });
    }

    card.addEventListener('mouseenter', () => {
      if (pickerKeyboardActive) {
        pickerKeyboardActive = false;
        updatePickerKeyboardFocusClasses();
      }
    });

    card.addEventListener('click', () => {
      openSongInStudio(s.id);
      closeChoreoPicker();
    });

    pickerSongsList.appendChild(card);
    if (isKbFocus) {
      card.scrollIntoView({ block: 'nearest' });
    }
  });
}

// ============================================================
// KChoreo Homepage Rendering & Filtering
// ============================================================
function initHomeViewControls() {
  if (logoHomeBtn) {
    logoHomeBtn.addEventListener('click', () => showHomeView(true, 'discover'));
  }
  if (navHomeBtn) {
    navHomeBtn.addEventListener('click', () => showHomeView(true, 'discover'));
  }
  if (navFavoritesBtn) {
    navFavoritesBtn.addEventListener('click', () => showHomeView(true, 'favorites'));
  }
  if (navStudioBtn) {
    navStudioBtn.addEventListener('click', () => {
      if (!currentSongId) {
        const fallbackId = catalogSongs['twice-likey'] ? 'twice-likey' : Object.keys(catalogSongs)[0];
        if (fallbackId) {
          openSongInStudio(fallbackId);
          return;
        }
      }
      showStudioView();
      if (currentSongId) {
        navigateHistoryUrl(buildSongRouteUrl(currentSongId));
      }
    });
  }

  if (homeSearchInput) {
    homeSearchInput.addEventListener('input', (e) => {
      homeSearchQuery = (e.target.value || '').trim();
      homeVisibleLimit = 48;
      if (homeSearchClear) {
        homeSearchClear.classList.toggle('hidden', !homeSearchQuery);
      }
      if (homeSearchQuery && homeActiveTab === 'favorites') {
        homeActiveTab = 'discover';
        updateHomeTabButtons();
      }
      renderHomeView();
    });
  }

  if (homeSearchClear) {
    homeSearchClear.addEventListener('click', () => {
      homeSearchQuery = '';
      if (homeSearchInput) {
        homeSearchInput.value = '';
        homeSearchInput.focus();
      }
      homeSearchClear.classList.add('hidden');
      renderHomeView();
    });
  }

  homeFilterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab || 'discover';
      homeActiveTab = targetTab;
      homeVisibleLimit = 48;
      if (targetTab === 'favorites') {
        homeArtistFilter = null;
        homeChoreoFilter = null;
        navigateHistoryUrl(buildHomeRouteUrl());
      } else if (targetTab === 'trending') homeSortBy = 'trending';
      else if (targetTab === 'alltime') homeSortBy = 'alltime';
      else if (targetTab === 'latest') homeSortBy = 'year';
      if (homeSortSelect) homeSortSelect.value = homeSortBy;
      updateHomeTabButtons();
      updateTopNavActiveState();
      renderHomeView();
    });
  });

  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      homeActiveTab = btn.dataset.jumpTab || 'trending';
      homeArtistFilter = null;
      homeChoreoFilter = null;
      homeVisibleLimit = 48;
      if (homeActiveTab === 'trending') homeSortBy = 'trending';
      else if (homeActiveTab === 'alltime') homeSortBy = 'alltime';
      else if (homeActiveTab === 'latest') homeSortBy = 'year';
      if (homeSortSelect) homeSortSelect.value = homeSortBy;
      updateHomeTabButtons();
      renderHomeView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  if (homeSortSelect) {
    homeSortSelect.addEventListener('change', (e) => {
      homeSortBy = e.target.value;
      homeVisibleLimit = 48;
      renderHomeView();
    });
  }

  const syncHomeFilterUrl = () => {
    if (homeArtistFilter && homeChoreoFilter) {
      navigateHistoryUrl(buildArtistRouteUrl(homeArtistFilter, homeChoreoFilter));
    } else if (homeArtistFilter) {
      navigateHistoryUrl(buildArtistRouteUrl(homeArtistFilter));
    } else if (homeChoreoFilter) {
      navigateHistoryUrl(buildChoreoRouteUrl(homeChoreoFilter));
    } else {
      navigateHistoryUrl(buildHomeRouteUrl());
    }
  };

  if (homeArtistFilterSelect) {
    homeArtistFilterSelect.addEventListener('change', (e) => {
      homeArtistFilter = e.target.value || null;
      homeVisibleLimit = 48;
      if (homeArtistFilter && homeActiveTab === 'favorites') {
        homeActiveTab = 'discover';
        updateHomeTabButtons();
      }
      syncHomeFilterUrl();
      renderHomeView();
    });
  }

  if (homeChoreoFilterSelect) {
    homeChoreoFilterSelect.addEventListener('change', (e) => {
      homeChoreoFilter = e.target.value || null;
      homeVisibleLimit = 48;
      if (homeChoreoFilter && homeActiveTab === 'favorites') {
        homeActiveTab = 'discover';
        updateHomeTabButtons();
      }
      syncHomeFilterUrl();
      renderHomeView();
    });
  }

  if (homeAgencyFilterEl) {
    homeAgencyFilterEl.addEventListener('change', (e) => {
      homeAgencyFilter = e.target.value || '';
      homeVisibleLimit = 48;
      if (homeAgencyFilter && homeActiveTab === 'favorites') {
        homeActiveTab = 'discover';
        updateHomeTabButtons();
      }
      renderHomeView();
    });
  }

  if (homeYearFilterEl) {
    homeYearFilterEl.addEventListener('change', (e) => {
      homeYearFilter = e.target.value || '';
      homeVisibleLimit = 48;
      if (homeYearFilter && homeActiveTab === 'favorites') {
        homeActiveTab = 'discover';
        updateHomeTabButtons();
      }
      renderHomeView();
    });
  }

  if (homeClearFacetsBtn) {
    homeClearFacetsBtn.addEventListener('click', () => {
      homeArtistFilter = null;
      homeChoreoFilter = null;
      homeAgencyFilter = '';
      homeYearFilter = '';
      if (homeArtistFilterSelect) homeArtistFilterSelect.value = '';
      if (homeChoreoFilterSelect) homeChoreoFilterSelect.value = '';
      if (homeAgencyFilterEl) homeAgencyFilterEl.value = '';
      if (homeYearFilterEl) homeYearFilterEl.value = '';
      syncHomeFilterUrl();
      renderHomeView();
    });
  }

  if (homeViewCardsBtn) {
    homeViewCardsBtn.addEventListener('click', () => setHomeDisplayMode('cards'));
  }
  if (homeViewTableBtn) {
    homeViewTableBtn.addEventListener('click', () => setHomeDisplayMode('table'));
  }

  if (homeLoadMoreBtn) {
    homeLoadMoreBtn.addEventListener('click', () => {
      homeVisibleLimit += 48;
      renderHomeView();
    });
  }
}

function updateHomeTabButtons() {
  homeFilterTabs.forEach((t) => {
    const isActive = (t.dataset.tab || 'discover') === homeActiveTab;
    t.classList.toggle('active', isActive);
  });
}

function createHomeSongCard(song, { isFeatured = false, isAboveFold = false, activeChoreoId = null } = {}) {
  const card = document.createElement('article');
  card.className = isFeatured ? 'choreo-video-card is-featured' : 'choreo-video-card';
  card.tabIndex = 0;

  const artistObj = catalogArtists.find((a) => a.id === song.artist_id);
  const avatarUrl = artistObj && artistObj.image;
  const thumbChain = getYoutubeThumbChain(song, 'home');
  const thumbUrl = thumbChain[0] || '';
  const releaseStr = formatSongReleaseDate(song);
  const rawCredits = getSongChoreographerCredits(song);
  const activeChObj = activeChoreoId ? choreographerById[activeChoreoId] : null;
  const activeNameLow = activeChObj && activeChObj.name ? activeChObj.name.toLowerCase() : '';

  // When viewing a choreographer's profile, put that choreographer first (no duplicate standalone role badge!)
  const credits = activeChoreoId
    ? [...rawCredits].sort((a, b) => {
        const aMatch = a.id === activeChoreoId || (activeNameLow && a.name.toLowerCase() === activeNameLow);
        const bMatch = b.id === activeChoreoId || (activeNameLow && b.name.toLowerCase() === activeNameLow);
        return (bMatch ? 1 : 0) - (aMatch ? 1 : 0);
      })
    : rawCredits;

  const tlBadgeHtml = isFeatured
    ? `<span class="choreo-badge-tl is-hot">${kcIcon('flame', 'kc-icon-sm')} ${releaseStr ? `${escapeHtml(releaseStr)} · Trending` : 'Trending Today'}</span>`
    : (releaseStr ? `<span class="choreo-badge-tl">${escapeHtml(releaseStr)}</span>` : '');

  const avatarHtml = avatarUrl
    ? `<img src="${avatarUrl}" class="choreo-card-avatar" alt="${escapeHtml(song.artist)}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="choreo-card-monogram" style="display:none;">${escapeHtml((song.artist || 'KP').slice(0, 2).toUpperCase())}</div>`
    : `<div class="choreo-card-monogram">${escapeHtml((song.artist || 'KP').slice(0, 2).toUpperCase())}</div>`;

  const tags = [];
  if (song.bpm) {
    tags.push(`<span class="choreo-mini-tag is-bpm">${Math.round(song.bpm)} BPM</span>`);
  }
  if (Array.isArray(song.dance_practice_versions) && song.dance_practice_versions.length > 1) {
    tags.push(`<span class="choreo-mini-tag">${kcIcon('video', 'kc-icon-sm')} ${song.dance_practice_versions.length} vers</span>`);
  }
  if (credits.length > 0) {
    const shownCredits = credits.slice(0, 3);
    shownCredits.forEach((cr) => {
      const isActiveCh = Boolean(
        activeChoreoId && (cr.id === activeChoreoId || (activeNameLow && cr.name.toLowerCase() === activeNameLow))
      );
      const roleShort = cr.role && cr.role !== 'Choreographer' ? ` · ${cr.role}` : '';
      tags.push(
        `<button type="button" class="choreo-mini-tag is-choreo is-choreo-btn${isActiveCh ? ' is-active-choreo' : ''}" data-choreo-id="${escapeHtml(cr.id || '')}" data-choreo-name="${escapeHtml(cr.name)}" title="Open profile for ${escapeHtml(cr.name)}">${escapeHtml(cr.name)}${escapeHtml(roleShort)}</button>`
      );
    });
    if (credits.length > 3) {
      tags.push(`<span class="choreo-mini-tag">+${credits.length - 3}</span>`);
    }
  }

  const thumbLoadAttr = (isFeatured || isAboveFold) ? 'fetchpriority="high"' : 'loading="lazy" fetchpriority="low"';
  const isFav = isSongFavorited(song.id);

  card.innerHTML = `
    <div class="choreo-thumb-wrap">
      ${thumbUrl ? `<img class="choreo-thumb-img" src="${thumbUrl}" alt="${escapeHtml(song.artist)} - ${escapeHtml(song.title)}" width="320" height="180" ${thumbLoadAttr} decoding="async" />` : ''}
      <div class="choreo-thumb-scrim"></div>
      ${tlBadgeHtml}
      <button type="button" class="card-fav-btn ${isFav ? 'is-favorited' : ''}" data-song-id="${escapeHtml(song.id)}" title="${isFav ? 'Remove from Favorites' : 'Save to Favorites'}" aria-label="${isFav ? 'Remove from Favorites' : 'Save to Favorites'}" aria-pressed="${isFav}">${isFav ? '★' : '☆'}</button>
      <span class="choreo-thumb-play">${kcIcon('play', 'kc-icon-sm')} Practice in Studio</span>
    </div>
    <div class="choreo-card-body">
      <div class="choreo-card-artist-row">
        ${avatarHtml}
        <div class="choreo-card-titles">
          <div class="choreo-card-title" title="${escapeHtml(song.title)}">${escapeHtml(song.title)}</div>
          <div class="choreo-card-artist">${escapeHtml(song.artist)}${song.artist_korean ? ` · ${escapeHtml(song.artist_korean)}` : ''}</div>
        </div>
      </div>
      ${tags.length ? `<div class="choreo-card-tags">${tags.join('')}</div>` : ''}
    </div>
  `;
  applyThumbFallbackHandlers(card.querySelector('.choreo-thumb-img'), thumbChain);

  const favBtn = card.querySelector('.card-fav-btn');
  if (favBtn) {
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(song.id);
    });
  }

  card.querySelectorAll('.is-choreo-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openChoreographerOrSearch(btn.dataset.choreoId, btn.dataset.choreoName);
    });
  });

  const launch = () => openSongInStudio(song.id);
  card.addEventListener('click', launch);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      launch();
    }
  });
  return card;
}

function renderHomeTrendingGrid(trendingPool) {
  if (!homeTrendingGrid) return;
  homeTrendingGrid.innerHTML = '';
  const visibleSongs = Array.isArray(trendingPool) ? trendingPool.slice(0, 16) : [];
  visibleSongs.forEach((s, idx) => {
    homeTrendingGrid.appendChild(createHomeSongCard(s, { isFeatured: idx === 0, isAboveFold: idx < 3 }));
  });
}

function getHomepageSongs() {
  return Object.values(catalogSongs).filter((s) => !s.is_nonstandard_video);
}

function getHomepageArtists() {
  const homeByArtist = {};
  getHomepageSongs().forEach((s) => {
    const aid = s.artist_id || '';
    homeByArtist[aid] = (homeByArtist[aid] || 0) + 1;
  });
  return catalogArtists
    .map((a) => ({ ...a, song_count: homeByArtist[a.id] || 0 }))
    .filter((a) => a.song_count > 0);
}

function renderHomeView() {
  if (!catalogSongs || Object.keys(catalogSongs).length === 0) return;
  const allSongs = getHomepageSongs();
  const homeArtists = getHomepageArtists();

  if (homeArtistFilterSelect) homeArtistFilterSelect.value = homeArtistFilter || '';
  if (homeChoreoFilterSelect) homeChoreoFilterSelect.value = homeChoreoFilter || '';
  if (homeAgencyFilterEl) homeAgencyFilterEl.value = homeAgencyFilter || '';
  if (homeYearFilterEl) homeYearFilterEl.value = homeYearFilter || '';

  if (homeClearFacetsBtn) {
    homeClearFacetsBtn.classList.toggle(
      'hidden',
      !homeArtistFilter && !homeChoreoFilter && !homeAgencyFilter && !homeYearFilter
    );
  }

  // Active Artist or Choreographer Data-Only Dossier Banner
  renderHomeDossierBar();

  const hasFacets = Boolean(homeAgencyFilter || homeYearFilter);
  const isFavoritesTab =
    homeActiveTab === 'favorites' && !homeSearchQuery && !homeArtistFilter && !homeChoreoFilter && !hasFacets;
  const isFiltering = Boolean(
    !isFavoritesTab && (homeSearchQuery || homeArtistFilter || homeChoreoFilter || hasFacets || homeActiveTab !== 'discover')
  );

  if (homeHero) homeHero.classList.toggle('hidden', isFavoritesTab);
  if (homeDiscoverContent) homeDiscoverContent.classList.toggle('hidden', isFiltering || isFavoritesTab);
  if (homeFilteredSection) homeFilteredSection.classList.toggle('hidden', !isFiltering);
  if (homeFavoritesSection) homeFavoritesSection.classList.toggle('hidden', !isFavoritesTab);
  updateTopNavActiveState();
  updateDocumentTitle();

  if (isFavoritesTab) {
    renderFavoritesSection();
    return;
  }

  if (!isFiltering) {
    // 1. Most Popular Today (Horizontal Scrollable Carousel)
    if (homeTrendingGrid) {
      const trendingPool = [...allSongs]
        .filter((s) => (s.dance_practice_recent_daily_views || 0) > 0)
        .sort((a, b) => (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0))
        .slice(0, 16);
      renderHomeTrendingGrid(trendingPool);
    }

    // 2. Most Recent Choreos (Horizontal Scrollable Carousel)
    if (homeRecentGrid) {
      homeRecentGrid.innerHTML = '';
      const recentReleases = [...allSongs]
        .sort(
          (a, b) =>
            getSongReleaseDateKey(b).localeCompare(getSongReleaseDateKey(a)) ||
            (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
            (b.dance_practice_views || 0) - (a.dance_practice_views || 0)
        )
        .slice(0, 16);
      recentReleases.forEach((s) => homeRecentGrid.appendChild(createHomeSongCard(s)));
    }

    // 3. Most Viewed (Horizontal Scrollable Carousel)
    if (homeAllTimeGrid) {
      homeAllTimeGrid.innerHTML = '';
      const allTimeSongs = [...allSongs]
        .filter((s) => (s.dance_practice_views || 0) > 0)
        .sort((a, b) => (b.dance_practice_views || 0) - (a.dance_practice_views || 0))
        .slice(0, 16);
      allTimeSongs.forEach((s) => homeAllTimeGrid.appendChild(createHomeSongCard(s)));
    }

    // 4. Browse by Artist (2-Row Horizontal Carousel)
    if (homeArtistsGrid) {
      homeArtistsGrid.innerHTML = '';
      const sortedArtists = [...homeArtists]
        .sort((a, b) => (Boolean(b.image) - Boolean(a.image)) || (b.song_count || 0) - (a.song_count || 0))
        .slice(0, 36);
      sortedArtists.forEach((a) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'home-artist-card';
        const imgHtml = a.image
          ? `<img src="${a.image}" class="home-artist-photo" alt="${escapeHtml(a.name)}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="home-artist-mono" style="display:none;">${escapeHtml(a.name.slice(0, 2).toUpperCase())}</div>`
          : `<div class="home-artist-mono">${escapeHtml(a.name.slice(0, 2).toUpperCase())}</div>`;
        btn.innerHTML = `
          ${imgHtml}
          <div class="home-artist-info">
            <div class="home-artist-name">${escapeHtml(a.name)}</div>
            <div class="home-artist-meta">${a.song_count} dance${a.song_count === 1 ? '' : 's'}${a.korean_name ? ` · ${escapeHtml(a.korean_name)}` : ''}</div>
          </div>
        `;
        btn.addEventListener('click', () => {
          selectArtistOnHome(a.id, true);
        });
        homeArtistsGrid.appendChild(btn);
      });
    }

    // 5. Browse by Choreographer (2-Row Horizontal Carousel)
    renderHomeChoreosGrid();
    requestAnimationFrame(() => syncAllHomeCarousels());
    return;
  }

  // Filtered / Search / Artist / Choreographer / Facet / Tab Mode
  let list = [...allSongs];
  let roleBySongId = {};

  if (homeArtistFilter) {
    list = list.filter((s) => s.artist_id === homeArtistFilter);
  }
  if (homeChoreoFilter) {
    const chObj = choreographerById[homeChoreoFilter];
    const allowedIds = new Set();
    if (chObj && Array.isArray(chObj.video_works)) {
      chObj.video_works.forEach((w) => {
        allowedIds.add(w.song_id);
        if (w.role) roleBySongId[w.song_id] = w.role;
      });
    }
    const targetNameLow = chObj && chObj.name ? chObj.name.toLowerCase() : '';
    list = list.filter((s) => {
      if (allowedIds.has(s.id)) return true;
      const matchedCredit = getSongChoreographerCredits(s).find(
        (cr) => cr.id === homeChoreoFilter || (targetNameLow && cr.name.toLowerCase() === targetNameLow)
      );
      if (matchedCredit) {
        if (!roleBySongId[s.id] && matchedCredit.role) roleBySongId[s.id] = matchedCredit.role;
        return true;
      }
      return false;
    });
  }
  if (homeAgencyFilter) {
    list = list.filter((s) => (s.agency || '').trim() === homeAgencyFilter);
  }
  if (homeYearFilter) {
    list = list.filter((s) => String(s.year || '') === homeYearFilter);
  }
  if (homeActiveTab === 'trending') {
    list = list.filter((s) => (s.dance_practice_recent_daily_views || 0) > 0);
  } else if (homeActiveTab === 'alltime') {
    list = list.filter((s) => (s.dance_practice_views || 0) > 0 || s.dance_practice_rank);
  }

  if (homeSearchQuery) {
    list = list.filter((s) => matchesLiberalSearch(s, homeSearchQuery));
  }

  // Sort
  if (homeSearchQuery && homeActiveTab === 'discover' && homeSortBy === 'trending') {
    list.sort((a, b) =>
      scoreLiberalSearchMatch(b, homeSearchQuery) - scoreLiberalSearchMatch(a, homeSearchQuery) ||
      (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
      (b.dance_practice_views || 0) - (a.dance_practice_views || 0)
    );
  } else if (homeSortBy === 'trending') {
    list.sort((a, b) =>
      (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
      (b.dance_practice_views || 0) - (a.dance_practice_views || 0)
    );
  } else if (homeSortBy === 'alltime') {
    list.sort((a, b) =>
      (b.dance_practice_views || 0) - (a.dance_practice_views || 0) ||
      (a.dance_practice_rank || 999999) - (b.dance_practice_rank || 999999)
    );
  } else if (homeSortBy === 'year') {
    list.sort((a, b) =>
      getSongReleaseDateKey(b).localeCompare(getSongReleaseDateKey(a)) ||
      (b.dance_practice_views || 0) - (a.dance_practice_views || 0)
    );
  } else if (homeSortBy === 'title') {
    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }

  const titles = {
    discover: hasFacets && !homeSearchQuery ? 'Filtered Choreographies' : 'Search Results',
    trending: `${kcIcon('flame', 'kc-icon-lg')} Most Popular Today`,
    alltime: `${kcIcon('trophy', 'kc-icon-lg')} Most Viewed`,
    latest: `${kcIcon('clock', 'kc-icon-lg')} Latest K-Pop Releases`
  };
  if (homeFilteredTitle) {
    if (homeChoreoFilter && homeArtistFilter) {
      const chObj = choreographerById[homeChoreoFilter];
      const aObj = catalogArtists.find((a) => a.id === homeArtistFilter);
      homeFilteredTitle.innerHTML = `${kcIcon('users', 'kc-icon-lg')} ${escapeHtml((aObj && aObj.name) || homeArtistFilter)} Choreographies by ${escapeHtml((chObj && chObj.name) || homeChoreoFilter)}`;
    } else if (homeChoreoFilter) {
      const chObj = choreographerById[homeChoreoFilter];
      homeFilteredTitle.innerHTML = `${kcIcon('users', 'kc-icon-lg')} Playable Choreographies by ${escapeHtml((chObj && chObj.name) || homeChoreoFilter)}`;
    } else if (homeArtistFilter) {
      homeFilteredTitle.innerHTML = `${kcIcon('mic', 'kc-icon-lg')} Artist Choreography Catalog`;
    } else {
      homeFilteredTitle.innerHTML = titles[homeActiveTab] || 'Choreographies';
    }
  }
  if (homeFilteredCount) {
    homeFilteredCount.textContent = `Showing ${Math.min(homeVisibleLimit, list.length)} of ${list.length} playable choreographies`;
  }

  updateHomeViewModeButtons();
  const visibleSlice = list.slice(0, homeVisibleLimit);

  if (homeDisplayMode === 'table' && homeFilteredTableWrap) {
    if (homeFilteredGrid) homeFilteredGrid.classList.add('hidden');
    homeFilteredTableWrap.classList.remove('hidden');
    renderHomeFilteredTable(visibleSlice, homeChoreoFilter);
  } else {
    if (homeFilteredTableWrap) homeFilteredTableWrap.classList.add('hidden');
    if (homeFilteredGrid) {
      homeFilteredGrid.classList.remove('hidden');
      homeFilteredGrid.innerHTML = '';
      if (list.length === 0) {
        homeFilteredGrid.innerHTML = `<div style="grid-column:1/-1; padding:40px; text-align:center; color:var(--text-secondary);">No matching playable choreographies found. Try another search term or clear filters.</div>`;
      } else {
        visibleSlice.forEach((s) => {
          homeFilteredGrid.appendChild(createHomeSongCard(s, { activeChoreoId: homeChoreoFilter }));
        });
      }
    }
  }

  if (homeLoadMoreWrap) {
    homeLoadMoreWrap.classList.toggle('hidden', list.length <= homeVisibleLimit);
  }

  // Render encyclopedic non-video works list at bottom when viewing an Artist or Choreographer
  renderHomeNonVideoSection();
}

// --- Export Functions for Active Song (Compact CSV & Standalone JSON) ---
function exportCurrentSongCsv() {
  if (!currentSongData) return;
  const meta = currentSongData.metadata || {};
  const title = meta.title || 'Song';
  const artist = meta.artist || 'Artist';
  const delayMs = meta.delay_ms !== undefined ? meta.delay_ms : (currentDelayMs || 0);

  const lines = [];
  lines.push(`# KChoreo (kchoreo.com) Dance Choreography Export`);
  lines.push(`# Song: ${title}`);
  lines.push(`# Artist: ${artist}`);
  lines.push(`# BPM: ${meta.bpm || 'N/A'}`);
  lines.push(`# Time Signature: ${meta.time_signature || '4/4'}`);
  lines.push(`# Video Delay (ms): ${delayMs}`);
  lines.push(`# YouTube ID: ${meta.youtube_id || ''}`);
  lines.push(`# Total Duration: ${formatTime(getSongTotalSeconds())}`);
  lines.push(`# Exported: ${new Date().toISOString()}`);
  lines.push(``);

  // 1. Major Markers Table
  lines.push(`# --- SONG SECTIONS (MAJOR MARKERS) ---`);
  lines.push(`section_id,section_name,section_type,dance_start_ms,dance_end_ms,song_start_ms,song_end_ms,first_bar,last_bar,num_bars`);
  if (currentSongData.major_markers) {
    currentSongData.major_markers.forEach((sec) => {
      const dStart = sec.dance_start_ms !== undefined ? sec.dance_start_ms : (sec.song_start_ms + delayMs);
      const dEnd = sec.dance_end_ms !== undefined ? sec.dance_end_ms : (sec.song_end_ms + delayMs);
      const row = [
        `"${sec.id || ''}"`,
        `"${sec.name || ''}"`,
        `"${sec.type || ''}"`,
        dStart,
        dEnd,
        sec.song_start_ms || 0,
        sec.song_end_ms || 0,
        sec.first_bar !== undefined ? sec.first_bar : '',
        sec.last_bar !== undefined ? sec.last_bar : '',
        sec.num_bars !== undefined ? sec.num_bars : ''
      ];
      lines.push(row.join(','));
    });
  }
  lines.push(``);

  // 2. Minor Markers & 8-Counts Table
  lines.push(`# --- BEAT GRID & 8-COUNTS (MINOR MARKERS) ---`);
  lines.push(`beat_idx,dance_ms,dance_time,song_ms,song_time,count,is_downbeat,is_bar_downbeat,is_half_measure,section_name,transition_cue`);
  const beatsList = currentSongData.beats || currentSongData.minor_markers || [];
  beatsList.forEach((b) => {
    const dMs = b.dance_ms !== undefined ? b.dance_ms : (b.song_ms + delayMs);
    const sMs = b.song_ms !== undefined ? b.song_ms : (b.dance_ms - delayMs);
    const cue = (b.transition_cue || '').replace(/"/g, '""');
    const row = [
      b.beat_idx !== undefined ? b.beat_idx : '',
      dMs,
      `"${formatTime(dMs / 1000)}"`,
      sMs,
      `"${formatTime(sMs / 1000)}"`,
      b.count || 1,
      Boolean(b.is_downbeat),
      Boolean(b.is_bar_downbeat || b.count === 1 || b.count === 5),
      Boolean(b.is_half_measure),
      `"${b.section_name || ''}"`,
      `"${cue}"`
    ];
    lines.push(row.join(','));
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const filename = `kchoreo_${artist.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
  downloadBlob(blob, filename);
}

function exportCurrentSongJson() {
  if (!currentSongData) return;
  const meta = currentSongData.metadata || {};
  const title = meta.title || 'song';
  const artist = meta.artist || 'artist';
  const jsonStr = JSON.stringify(dehydrateSongData(currentSongData), null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const filename = `kchoreo_${artist.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
  downloadBlob(blob, filename);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function setupSongData() {
  if (!currentSongData) return;

  currentDelayMs = currentSongData.metadata.delay_ms || 0;

  const bpmNum = currentSongData.metadata.bpm || 132;
  if (bpmVal) bpmVal.textContent = bpmNum.toFixed(1);
  if (mobileBpmVal) {
    const rounded1 = Math.round(bpmNum * 10) / 10;
    mobileBpmVal.textContent = Number.isInteger(rounded1) ? String(rounded1) : rounded1.toFixed(1);
  }
  if (timeSigVal && currentSongData.metadata.time_signature) {
    const sig = String(currentSongData.metadata.time_signature).trim();
    if (sig === '4/4') {
      timeSigVal.innerHTML = '<svg class="kc-icon kc-common-time" aria-hidden="true"><use href="#ic-common-time"/></svg> 4/4 Time';
      if (timeSigTag) {
        timeSigTag.title = '4/4 (Common Time)';
        timeSigTag.setAttribute('aria-label', '4/4 Common Time');
      }
    } else {
      timeSigVal.innerHTML = `${kcIcon('music')} ${escapeHtml(sig)} Time`;
      if (timeSigTag) {
        timeSigTag.title = `${sig} Time Signature`;
        timeSigTag.setAttribute('aria-label', `${sig} Time`);
      }
    }
  }

  // Clean slate reset of all playback and visual states
  lastTriggeredBeatIdx = -1;
  lastRenderedDuration = 0;
  lastNavTargetIdx = null;
  lastNavAtMs = 0;
  clearActiveLoop();

  if (seekBar) seekBar.value = 0;
  if (currentTimeLabel) currentTimeLabel.textContent = '00:00.0';
  const initialDurSec = getSongTotalSeconds();
  if (durationLabel && initialDurSec > 0) durationLabel.textContent = formatTime(initialDurSec);
  if (timelinePlayhead) timelinePlayhead.style.left = '0%';
  if (timelineScrollViewport) timelineScrollViewport.scrollLeft = 0;
  timelineUserScrollUntilMs = 0;

  if (currentSectionBadge && currentSongData.major_markers && currentSongData.major_markers.length > 0) {
    currentSectionBadge.textContent = currentSongData.major_markers[0].name;
  }
  if (sectionTransitionCue) {
    sectionTransitionCue.textContent = '';
    sectionTransitionCue.classList.add('hidden');
  }
  if (countsRowWrapper) {
    countsRowWrapper.classList.remove('is-half-measure-active', 'is-transition-warn');
  }

  beatCircles.forEach((c) => {
    c.classList.remove('active', 'muted-half-measure', 'warning-beat');
  });

  for (let c = 1; c <= 8; c++) {
    const fillEl = document.getElementById(`subbeatFill-${c}`);
    if (fillEl) fillEl.style.width = '0%';
  }

  if (currentCountDisplay) currentCountDisplay.textContent = 'Count: 1';

  renderTimeline();
  renderSeekBarTicks();
  lastRenderedDuration = initialDurSec;
  lastRenderedSongId = currentSongId;
}

// Get Currently Active Section based on Playback Time
function getCurrentSection() {
  if (!currentSongData || !currentSongData.major_markers || !ytPlayer || !ytPlayer.getCurrentTime) return null;
  const currentMs = ytPlayer.getCurrentTime() * 1000;
  return currentSongData.major_markers.find((sec) => {
    const sMs = sec.song_start_ms + currentDelayMs;
    const eMs = sec.song_end_ms + currentDelayMs;
    return currentMs >= sMs && currentMs < eMs;
  });
}

// --- Render Song Structure Timeline (Left Edge = Exact Start Timestamp!) ---
let timelineDragState = {
  active: false,
  startIdx: -1,
  currentIdx: -1,
  startX: 0,
  movedAcrossSections: false,
};
let suppressNextTimelineClick = false;
let timelineUserScrollUntilMs = 0;
let isProgrammaticTimelineScroll = false;
let programmaticTimelineScrollTimer = null;
let lastTimelineAutoScrollAtMs = 0;
let timelineScrollControlBound = false;

function syncTimelineMobileTrackWidth() {
  if (!timelineScrollTrack) return;
  if (!isMobileViewport()) {
    timelineScrollTrack.style.width = '';
    timelineScrollTrack.style.minWidth = '';
    return;
  }
  const totalSec = getSongTotalSeconds();
  const numSecs = (currentSongData && Array.isArray(currentSongData.major_markers))
    ? currentSongData.major_markers.length
    : 10;
  const trackPx = Math.max(820, Math.round(totalSec * 5.6), numSecs * 84);
  timelineScrollTrack.style.width = `${trackPx}px`;
}

function initTimelineScrollControl() {
  if (timelineScrollControlBound || !timelineScrollViewport) return;
  timelineScrollControlBound = true;

  const markUserScrolling = () => {
    timelineUserScrollUntilMs = performance.now() + 4000;
  };

  timelineScrollViewport.addEventListener('touchstart', markUserScrolling, { passive: true });
  timelineScrollViewport.addEventListener('wheel', markUserScrolling, { passive: true });
  timelineScrollViewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') markUserScrolling();
  }, { passive: true });
  timelineScrollViewport.addEventListener('scroll', () => {
    if (!isProgrammaticTimelineScroll) {
      timelineUserScrollUntilMs = performance.now() + 3500;
    }
  }, { passive: true });
}

function autoScrollTimelineToPlayhead(pct, { force = false } = {}) {
  if (!timelineScrollViewport || !timelineScrollTrack || !isMobileViewport()) return;
  const maxScroll = timelineScrollViewport.scrollWidth - timelineScrollViewport.clientWidth;
  if (maxScroll <= 8) return;

  const now = performance.now();
  if (!force) {
    if (now < timelineUserScrollUntilMs) return;
    if (now - lastTimelineAutoScrollAtMs < 140) return;
  }

  const playheadX = (pct / 100) * timelineScrollTrack.scrollWidth;
  const cw = timelineScrollViewport.clientWidth;
  const sl = timelineScrollViewport.scrollLeft;

  const outOfComfortZone = playheadX < sl + cw * 0.20 || playheadX > sl + cw * 0.68;
  if (!force && !outOfComfortZone) return;

  const target = Math.max(0, Math.min(maxScroll, playheadX - cw * 0.34));
  if (Math.abs(target - sl) < 3) return;

  isProgrammaticTimelineScroll = true;
  if (programmaticTimelineScrollTimer) clearTimeout(programmaticTimelineScrollTimer);
  programmaticTimelineScrollTimer = setTimeout(() => {
    isProgrammaticTimelineScroll = false;
  }, 450);

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    timelineScrollViewport.scrollTo({
      left: target,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  } catch (e) {
    timelineScrollViewport.scrollLeft = target;
  }
  lastTimelineAutoScrollAtMs = now;
}

function isSectionIdxInActiveLoop(idx) {
  if (!activeLoop || idx < 0) return false;
  if (typeof activeLoop.startIdx === 'number' && typeof activeLoop.endIdx === 'number') {
    return idx >= activeLoop.startIdx && idx <= activeLoop.endIdx;
  }
  const markers = (currentSongData && currentSongData.major_markers) || [];
  const sec = markers[idx];
  return Boolean(sec && activeLoop.name === sec.name);
}

function updateTimelineDragPreview(minIdx, maxIdx) {
  const segEls = document.querySelectorAll('.timeline-segment');
  segEls.forEach((el) => {
    const idx = el.dataset.sectionIdx !== undefined ? parseInt(el.dataset.sectionIdx, 10) : -1;
    const inDrag = minIdx >= 0 && maxIdx >= minIdx && idx >= minIdx && idx <= maxIdx;
    el.classList.toggle('is-drag-selecting', inDrag);
  });
}

function getTimelineSectionIdxAtClientX(clientX) {
  if (!structureTimeline || !currentSongData || !currentSongData.major_markers) return -1;
  const markers = currentSongData.major_markers;
  if (markers.length === 0) return -1;
  const totalSec = getSongTotalSeconds();
  if (totalSec <= 0) return -1;

  const rect = structureTimeline.getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  const songMs = pct * totalSec * 1000 - currentDelayMs;

  if (songMs <= markers[0].song_start_ms) return 0;
  for (let i = 0; i < markers.length; i++) {
    if (songMs >= markers[i].song_start_ms && songMs <= markers[i].song_end_ms) {
      return i;
    }
    if (i < markers.length - 1 && songMs > markers[i].song_end_ms && songMs < markers[i + 1].song_start_ms) {
      const dCurr = songMs - markers[i].song_end_ms;
      const dNext = markers[i + 1].song_start_ms - songMs;
      return dCurr <= dNext ? i : i + 1;
    }
  }
  return markers.length - 1;
}

function renderTimeline() {
  if (!currentSongData || !currentSongData.major_markers) return;

  const totalSec = getSongTotalSeconds();
  const segmentsContainer = document.getElementById('timelineSegments');
  if (!segmentsContainer || totalSec <= 0) return;
  syncTimelineMobileTrackWidth();
  segmentsContainer.innerHTML = '';

  const isDanceBreakSec = (s) => s.type === 'dance-break' || (s.name || '').toLowerCase().includes('dance break');
  const totalDanceBreaks = currentSongData.major_markers.filter(isDanceBreakSec).length;
  let danceBreakIdx = 0;

  currentSongData.major_markers.forEach((sec, idx) => {
    const startSec = (sec.song_start_ms + currentDelayMs) / 1000;
    const endSec = (sec.song_end_ms + currentDelayMs) / 1000;
    const durSec = Math.max(0.1, endSec - startSec);

    // Leftmost border is EXACTLY start timestamp percentage
    const startPct = Math.max(0, (startSec / totalSec) * 100);
    const widthPct = Math.min(100 - startPct, (durSec / totalSec) * 100);

    const seg = document.createElement('div');
    seg.className = `timeline-segment type-${sec.type}`;
    seg.dataset.sectionName = sec.name;
    seg.dataset.sectionIdx = String(idx);
    seg.style.position = 'absolute';
    seg.style.left = `${startPct}%`;
    seg.style.width = `${widthPct}%`;
    const hasInterlude = Boolean(sec.interlude_bars && sec.num_bars > sec.interlude_bars);
    let tooltip = `${sec.name} (${formatTime(startSec)} - ${formatTime(endSec)})\n• Click to seek / toggle loop if active\n• Double-click to loop section\n• Drag across sections to loop a range`;
    if (hasInterlude) {
      tooltip += `\n• Includes ${sec.interlude_bars}-bar Re-Intro (bars ${sec.interlude_first_bar}–${sec.interlude_last_bar})`;
    }
    seg.title = tooltip;

    // Instrumental dance break: "Dance" on top, "Break" (or "Break N" when multiple) on bottom
    if (isDanceBreakSec(sec)) {
      danceBreakIdx += 1;
      const numMatch = (sec.name || '').match(/dance\s+break\s+([\d,]+)\s*$/i);
      const breakSuffix = numMatch ? numMatch[1] : (totalDanceBreaks > 1 ? String(danceBreakIdx) : '');
      const topSpan = document.createElement('span');
      topSpan.className = 'break-top';
      topSpan.textContent = 'Dance';
      const subSpan = document.createElement('span');
      subSpan.className = 'break-sub';
      subSpan.textContent = breakSuffix ? `Break ${breakSuffix}` : 'Break';
      seg.appendChild(topSpan);
      seg.appendChild(subSpan);
    } else if (hasInterlude) {
      seg.classList.add('has-interlude');
      const pct = Math.round((sec.interlude_bars / sec.num_bars) * 100);
      seg.innerHTML = `<span class="seg-main-label">${sec.name}</span><span class="seg-interlude-zone" style="width:${pct}%"><span>Int.</span></span>`;
    } else {
      seg.textContent = sec.name;
    }

    if (isSectionIdxInActiveLoop(idx)) {
      seg.classList.add('is-looping');
    }

    seg.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || isMobileViewport()) return;
      e.preventDefault();
      timelineDragState = {
        active: true,
        startIdx: idx,
        currentIdx: idx,
        startX: e.clientX,
        movedAcrossSections: false,
      };
    });

    // Single Click:
    // - If clicking on the currently looping section: toggle loop off
    // - If clicking on the currently playing section: start looping it
    // - If clicking OUTSIDE the current/looped section: cancel active loop and jump!
    seg.addEventListener('click', (e) => {
      e.stopPropagation();
      if (suppressNextTimelineClick) {
        suppressNextTimelineClick = false;
        return;
      }
      const curSec = getCurrentSection();
      const isCurSec = (curSec && curSec.name === sec.name);

      if (isCurSec) {
        if (isSectionIdxInActiveLoop(idx)) {
          clearActiveLoop();
        } else {
          loopSectionsRange(idx, idx);
        }
      } else {
        // User clicked outside the currently looped section: cancel loop and jump!
        if (activeLoop) {
          clearActiveLoop();
        }
        if (leadInEnabled) {
          const bpm = currentSongData.metadata.bpm || 132;
          const oneBarSec = (4 * 60) / bpm;
          const leadInSec = Math.max(0, startSec - oneBarSec);
          seekTo(leadInSec, false);
        } else {
          seekTo(startSec, false);
        }
      }
    });

    // Double-click: Loop section immediately and jump to start (or lead-in)
    seg.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      loopSectionsRange(idx, idx);
    });

    segmentsContainer.appendChild(seg);
  });

  renderTimelineTicks();
}

// --- Render Section Bar Ticks Ruler (Top & Bottom Rulers for Active Song) ---
function renderTimelineTicks() {
  const ticksTop = document.getElementById('timelineTicksTop');
  const ticksBottom = document.getElementById('timelineTicksBottom');
  if (!ticksTop || !ticksBottom || !currentSongData) return;

  ticksTop.innerHTML = '';
  ticksBottom.innerHTML = '';

  const totalSec = getSongTotalSeconds();
  if (totalSec <= 0) return;

  const fragTop = document.createDocumentFragment();
  const fragBottom = document.createDocumentFragment();

  // 1. Minor Markers: individual beats & bar downbeats
  const beatsList = currentSongData.minor_markers || currentSongData.beats || [];
  beatsList.forEach((b) => {
    const beatSec = (b.dance_ms !== undefined ? b.dance_ms : (b.song_ms + currentDelayMs)) / 1000;
    const pct = (beatSec / totalSec) * 100;
    if (pct < 0 || pct > 100) return;

    const tickTop = document.createElement('div');
    tickTop.className = 'timeline-tick minor-beat';
    tickTop.style.left = `${pct}%`;

    const tickBottom = document.createElement('div');
    tickBottom.className = 'timeline-tick minor-beat';
    tickBottom.style.left = `${pct}%`;

    if (b.is_half_measure) {
      tickTop.classList.add('is-half-measure');
      tickBottom.classList.add('is-half-measure');
      tickTop.title = `Beat ${b.beat_idx} (Half-Measure Count ${b.count})`;
      tickBottom.title = `Beat ${b.beat_idx} (Half-Measure Count ${b.count})`;
    } else if (b.is_downbeat || b.count === 1) {
      tickTop.classList.add('is-downbeat');
      tickBottom.classList.add('is-downbeat');
      tickTop.title = `Beat ${b.beat_idx} (Downbeat Count 1)`;
      tickBottom.title = `Beat ${b.beat_idx} (Downbeat Count 1)`;
    } else if (b.is_bar_downbeat || b.count === 5) {
      tickTop.classList.add('is-bar');
      tickBottom.classList.add('is-bar');
      tickTop.title = `Beat ${b.beat_idx} (Midpoint Count 5)`;
      tickBottom.title = `Beat ${b.beat_idx} (Midpoint Count 5)`;
    }

    fragTop.appendChild(tickTop);
    fragBottom.appendChild(tickBottom);
  });

  // 2. Major Markers: section beginnings and endings
  if (currentSongData.major_markers) {
    currentSongData.major_markers.forEach((sec) => {
      const startSec = (sec.song_start_ms + currentDelayMs) / 1000;
      const endSec = (sec.song_end_ms + currentDelayMs) / 1000;
      const startPct = (startSec / totalSec) * 100;
      const endPct = (endSec / totalSec) * 100;

      if (startPct >= 0 && startPct <= 100) {
        const topStart = document.createElement('div');
        topStart.className = 'timeline-tick major-marker major-start';
        topStart.style.left = `${startPct}%`;
        topStart.title = `${sec.name} Start`;
        fragTop.appendChild(topStart);

        const botStart = document.createElement('div');
        botStart.className = 'timeline-tick major-marker major-start';
        botStart.style.left = `${startPct}%`;
        botStart.title = `${sec.name} Start`;
        fragBottom.appendChild(botStart);
      }

      if (endPct >= 0 && endPct <= 100) {
        const topEnd = document.createElement('div');
        topEnd.className = 'timeline-tick major-marker major-end';
        topEnd.style.left = `${endPct}%`;
        topEnd.title = `${sec.name} End`;
        fragTop.appendChild(topEnd);

        const botEnd = document.createElement('div');
        botEnd.className = 'timeline-tick major-marker major-end';
        botEnd.style.left = `${endPct}%`;
        botEnd.title = `${sec.name} End`;
        fragBottom.appendChild(botEnd);
      }
    });
  }

  ticksTop.appendChild(fragTop);
  ticksBottom.appendChild(fragBottom);
}


// --- Render Seek Bar Ticks Ruler: Minor Markers (Beats) & Major Markers (Section Bars) ---
function renderSeekBarTicks() {
  if (!currentSongData || !seekBarTicks) return;
  seekBarTicks.innerHTML = '';

  const totalSec = getSongTotalSeconds();
  if (totalSec <= 0) return;

  const fragment = document.createDocumentFragment();

  // 1. Minor Markers: individual beats (subtle ruler tick marks)
  const beatsList = currentSongData.minor_markers || currentSongData.beats || [];
  beatsList.forEach((b) => {
    const beatSec = b.dance_ms / 1000;
    const pct = (beatSec / totalSec) * 100;
    if (pct < 0 || pct > 100) return;

    const tick = document.createElement('div');
    tick.className = 'seekbar-tick minor-beat';
    tick.style.left = `${pct}%`;

    if (b.is_half_measure) {
      tick.classList.add('is-half-measure');
      tick.title = `Beat ${b.beat_idx} (Half-Measure Count ${b.count})`;
    } else if (b.is_downbeat || b.count === 1) {
      tick.classList.add('is-downbeat');
      tick.title = `Beat ${b.beat_idx} (Downbeat Count 1)`;
    } else if (b.is_bar_downbeat || b.count === 5) {
      tick.classList.add('is-bar');
      tick.title = `Beat ${b.beat_idx} (Midpoint Count 5)`;
    }
    fragment.appendChild(tick);
  });

  // 2. Major Markers: section beginnings and endings (clean thin notches)
  if (currentSongData.major_markers) {
    currentSongData.major_markers.forEach((sec) => {
      const startSec = (sec.song_start_ms + currentDelayMs) / 1000;
      const endSec = (sec.song_end_ms + currentDelayMs) / 1000;

      const startPct = (startSec / totalSec) * 100;
      const endPct = (endSec / totalSec) * 100;

      if (startPct >= 0 && startPct <= 100) {
        const startTick = document.createElement('div');
        startTick.className = 'seekbar-tick major-marker major-start';
        startTick.style.left = `${startPct}%`;
        startTick.title = `${sec.name} Start (Bar ${sec.first_bar || ''})`;
        fragment.appendChild(startTick);
      }

      if (endPct >= 0 && endPct <= 100) {
        const endTick = document.createElement('div');
        endTick.className = 'seekbar-tick major-marker major-end';
        endTick.style.left = `${endPct}%`;
        endTick.title = `${sec.name} End (Bar ${sec.last_bar || ''})`;
        fragment.appendChild(endTick);
      }
    });
  }

  seekBarTicks.appendChild(fragment);
}

// --- Loop Management ---
function loopSectionsRange(idxA, idxB) {
  const markers = (currentSongData && currentSongData.major_markers) || [];
  if (markers.length === 0) return;
  const minIdx = Math.max(0, Math.min(idxA, idxB));
  const maxIdx = Math.min(markers.length - 1, Math.max(idxA, idxB));
  const firstSec = markers[minIdx];
  const lastSec = markers[maxIdx];
  if (!firstSec || !lastSec) return;

  const sMs = firstSec.song_start_ms + currentDelayMs;
  const eMs = lastSec.song_end_ms + currentDelayMs;
  const bpm = currentSongData ? (currentSongData.metadata.bpm || 132) : 132;
  const oneBarMs = (4 * 60000) / bpm;
  const leadInMs = Math.max(0, sMs - oneBarMs);
  const label = minIdx === maxIdx ? firstSec.name : `${firstSec.name} → ${lastSec.name}`;

  activeLoop = {
    type: 'section',
    startMs: sMs,
    endMs: eMs,
    leadInMs: leadInMs,
    startIdx: minIdx,
    endIdx: maxIdx,
    name: label
  };

  updateLoopUI();

  // Jump to lead-in if enabled, otherwise startMs
  const jumpMs = leadInEnabled ? leadInMs : sMs;
  seekTo(jumpMs / 1000, false);
}

function loopSection(sec) {
  if (!sec) return;
  const markers = (currentSongData && currentSongData.major_markers) || [];
  const idx = markers.findIndex((m) => m === sec || (m.name === sec.name && m.song_start_ms === sec.song_start_ms));
  if (idx >= 0) {
    loopSectionsRange(idx, idx);
    return;
  }

  const sMs = sec.song_start_ms + currentDelayMs;
  const eMs = sec.song_end_ms + currentDelayMs;
  const bpm = currentSongData ? (currentSongData.metadata.bpm || 132) : 132;
  const oneBarMs = (4 * 60000) / bpm;
  const leadInMs = Math.max(0, sMs - oneBarMs);

  activeLoop = {
    type: 'section',
    startMs: sMs,
    endMs: eMs,
    leadInMs: leadInMs,
    name: sec.name
  };

  updateLoopUI();

  // Jump to lead-in if enabled, otherwise startMs
  const jumpMs = leadInEnabled ? leadInMs : sMs;
  seekTo(jumpMs / 1000, false);
}

function clearActiveLoop() {
  activeLoop = null;
  updateLoopUI();
  if (leadInStatusBadge) leadInStatusBadge.classList.add('hidden');
}

function updateLoopUI() {
  if (loopToggleBtn) {
    loopToggleBtn.setAttribute('aria-pressed', String(Boolean(activeLoop)));
  }
  if (activeLoop) {
    if (loopStatusBadge) {
      loopStatusBadge.textContent = `🔁 Loop: ${activeLoop.name} ✕`;
      loopStatusBadge.classList.remove('hidden');
    }
    if (loopToggleBtn) {
      loopToggleBtn.classList.add('active');
    }
  } else {
    if (loopStatusBadge) {
      loopStatusBadge.classList.add('hidden');
    }
    if (loopToggleBtn) {
      loopToggleBtn.classList.remove('active');
    }
  }

  // Highlight looping section segment(s)
  const segEls = document.querySelectorAll('.timeline-segment');
  segEls.forEach((el) => {
    const segIdx = el.dataset.sectionIdx !== undefined ? parseInt(el.dataset.sectionIdx, 10) : -1;
    const isLoopSeg = activeLoop && ((segIdx >= 0 && isSectionIdxInActiveLoop(segIdx)) || el.dataset.sectionName === activeLoop.name);
    el.classList.toggle('is-looping', Boolean(isLoopSeg));
  });
}

// --- Section Transport Navigation (Rewind / Previous Section & Next Section) ---
function getSectionDanceStartMs(sec) {
  return sec.dance_start_ms !== undefined ? sec.dance_start_ms : (sec.song_start_ms + currentDelayMs);
}

function getSectionJumpSeconds(sec) {
  const sMs = getSectionDanceStartMs(sec);
  if (leadInEnabled && currentSongData) {
    const bpm = (currentSongData.metadata && currentSongData.metadata.bpm) || 132;
    const oneBarMs = (4 * 60000) / bpm;
    return Math.max(0, sMs - oneBarMs) / 1000;
  }
  return Math.max(0, sMs) / 1000;
}

function findActiveOrLatestSectionIdx(currentMs) {
  const markers = (currentSongData && currentSongData.major_markers) || [];
  let idx = 0;
  for (let i = 0; i < markers.length; i++) {
    if (getSectionDanceStartMs(markers[i]) <= currentMs + 80) {
      idx = i;
    } else {
      break;
    }
  }
  return idx;
}

function rewindOrPrevSection() {
  const markers = (currentSongData && currentSongData.major_markers) || [];
  if (markers.length === 0 || !ytPlayer || !ytPlayer.getCurrentTime) return;

  const now = performance.now();
  const currentMs = ytPlayer.getCurrentTime() * 1000;

  let targetIdx;
  if (lastNavTargetIdx !== null && (now - lastNavAtMs) < 2500 && lastNavTargetIdx < markers.length) {
    targetIdx = Math.max(0, lastNavTargetIdx - 1);
  } else {
    const curIdx = findActiveOrLatestSectionIdx(currentMs);
    const elapsedInSectionMs = currentMs - getSectionDanceStartMs(markers[curIdx]);
    if (elapsedInSectionMs > 2000) {
      targetIdx = curIdx;
    } else {
      targetIdx = Math.max(0, curIdx - 1);
    }
  }

  const targetSec = markers[targetIdx];
  if (activeLoop && !isSectionIdxInActiveLoop(targetIdx)) {
    clearActiveLoop();
  }
  lastNavTargetIdx = targetIdx;
  lastNavAtMs = now;
  seekTo(getSectionJumpSeconds(targetSec), false);
}

function nextSection() {
  const markers = (currentSongData && currentSongData.major_markers) || [];
  if (markers.length === 0 || !ytPlayer || !ytPlayer.getCurrentTime) return;

  const now = performance.now();
  const currentMs = ytPlayer.getCurrentTime() * 1000;

  let baseIdx;
  if (lastNavTargetIdx !== null && (now - lastNavAtMs) < 2500 && lastNavTargetIdx < markers.length) {
    baseIdx = lastNavTargetIdx;
  } else if (currentMs < getSectionDanceStartMs(markers[0]) - 200) {
    baseIdx = -1;
  } else {
    baseIdx = findActiveOrLatestSectionIdx(currentMs);
  }

  const targetIdx = Math.min(markers.length - 1, baseIdx + 1);
  const targetSec = markers[targetIdx];
  if (activeLoop && !isSectionIdxInActiveLoop(targetIdx)) {
    clearActiveLoop();
  }
  lastNavTargetIdx = targetIdx;
  lastNavAtMs = now;
  seekTo(getSectionJumpSeconds(targetSec), false);
}

// --- Format Time Utilities ---
function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00.0';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
}

// Lead-In Toggle
if (leadInToggleBtn) {
  leadInToggleBtn.addEventListener('click', () => {
    toggleLeadIn();
  });
}

// Metronome Toggle
if (metronomeToggle) {
  metronomeToggle.addEventListener('change', (e) => {
    initAudio();
    metronomeEnabled = e.target.checked;
  });
}

// Song Selector Change
if (songSelect) {
  songSelect.addEventListener('change', (e) => {
    setSong(e.target.value);
  });
}

// --- High Precision Playback Tick Loop (Runs at 40fps for butter-smooth progress) ---
function onPlaybackTick() {
  if (!ytPlayer || !ytPlayer.getCurrentTime) return;
  if (!isYtPlayerSyncedToCurrentSong()) return;
  const currentSec = ytPlayer.getCurrentTime();
  const currentMs = currentSec * 1000;
  const totalSec = getSongTotalSeconds();

  // Continuously verify and sync duration if video loaded asynchronously
  checkAndSyncDuration();

  if (!isSeeking) {
    if (currentTimeLabel) currentTimeLabel.textContent = formatTime(currentSec);
    if (durationLabel && totalSec > 0) durationLabel.textContent = formatTime(totalSec);
    if (timelineTimeDisplay) timelineTimeDisplay.textContent = formatTime(currentSec);
    if (seekBar && totalSec > 0) seekBar.value = (currentSec / totalSec) * 100;
  }

  // 1. Loop Enforcement
  if (activeLoop) {
    const effectiveStartMs = (leadInEnabled && activeLoop.leadInMs != null) ? activeLoop.leadInMs : activeLoop.startMs;
    if (currentMs >= activeLoop.endMs || currentMs < effectiveStartMs - 800) {
      seekTo(effectiveStartMs / 1000, false);
      return;
    }

    // Lead-in visual badge indicator
    if (leadInStatusBadge) {
      if (leadInEnabled && currentMs < activeLoop.startMs) {
        leadInStatusBadge.textContent = `🎬 5-6-7-8 Lead-In: ${activeLoop.name}`;
        leadInStatusBadge.classList.remove('hidden');
      } else {
        leadInStatusBadge.classList.add('hidden');
      }
    }
  } else if (leadInStatusBadge) {
    leadInStatusBadge.classList.add('hidden');
  }

  // 2. Playhead on Song Structure Timeline
  const pct = Math.min(100, Math.max(0, (currentSec / totalSec) * 100));
  if (timelinePlayhead && totalSec > 0) {
    timelinePlayhead.style.left = `${pct}%`;
    const playingState = (typeof YT !== 'undefined' && YT.PlayerState) ? YT.PlayerState.PLAYING : 1;
    if (ytPlayer && typeof ytPlayer.getPlayerState === 'function' && ytPlayer.getPlayerState() === playingState) {
      autoScrollTimelineToPlayhead(pct);
    }
  }

  // 3. Active Section Detection
  if (currentSongData && currentSongData.major_markers) {
    const currentSecItem = currentSongData.major_markers.find((sec) => {
      const sMs = sec.song_start_ms + currentDelayMs;
      const eMs = sec.song_end_ms + currentDelayMs;
      return currentMs >= sMs && currentMs < eMs;
    });

    if (currentSecItem && currentSectionBadge) {
      let badgeLabel = currentSecItem.name;
      if (currentSecItem.interlude_bars) {
        const interludeStartMs = (currentSecItem.interlude_dance_start_ms !== undefined)
          ? currentSecItem.interlude_dance_start_ms
          : (currentSecItem.interlude_song_start_ms + currentDelayMs);
        if (currentMs >= interludeStartMs) {
          badgeLabel = `${currentSecItem.name} • Re-Intro`;
        }
      }
      currentSectionBadge.textContent = badgeLabel;
    }
  }

  // 4. Continuous Sub-Beat Progress Fill (e, &, a)
  // User improvement: Smoothly lights up the runway inside the NEXT approaching count button!
  if (currentSongData && currentSongData.beats && currentSongData.beats.length > 0) {
    const beats = currentSongData.beats;
    let curBeatIdx = -1;
    for (let i = 0; i < beats.length; i++) {
      if (beats[i].dance_ms <= currentMs) {
        curBeatIdx = i;
      } else {
        break;
      }
    }

    if (curBeatIdx >= 0) {
      const curBeat = beats[curBeatIdx];
      const nextBeatMs = (curBeatIdx + 1 < beats.length) ? beats[curBeatIdx + 1].dance_ms : (curBeat.dance_ms + 454);
      const beatDur = Math.max(100, nextBeatMs - curBeat.dance_ms);
      const elapsedInBeat = Math.max(0, currentMs - curBeat.dance_ms);
      const fraction = Math.min(1.0, elapsedInBeat / beatDur);
      const progressPct = (fraction * 100).toFixed(1);

      // The count button that receives the approaching "e & a" runway
      const targetCount = (curBeat.is_half_measure && curBeat.count === 4)
        ? 1
        : ((curBeat.count % 8) + 1);

      // Light up subbeat progress on targetCount button, reset all others to 0%
      for (let c = 1; c <= 8; c++) {
        const fillEl = document.getElementById(`subbeatFill-${c}`);
        if (fillEl) {
          if (c === targetCount) {
            fillEl.style.width = `${progressPct}%`;
          } else {
            fillEl.style.width = '0%';
          }
        }
      }
    }
  }

  // 5. Dance 8-Count, Downbeats & 1-Measure Shift Warning (Beats 320-324 in LIKEY)
  if (currentSongData && currentSongData.beats) {
    const beatIndex = currentSongData.beats.findIndex((b) => Math.abs(b.dance_ms - currentMs) < 160);

    if (beatIndex !== -1 && beatIndex !== lastTriggeredBeatIdx) {
      lastTriggeredBeatIdx = beatIndex;
      const bObj = currentSongData.beats[beatIndex];
      const count = bObj.count;

      // Downbeat visual badge / count text
      if (currentCountDisplay) {
        if (bObj.is_half_measure) {
          currentCountDisplay.textContent = `Count: ${count} ⚠️ (1-Measure Shift: 1 to 4 only)`;
        } else if (bObj.is_downbeat) {
          currentCountDisplay.textContent = `Count: ${count} ★ DOWNBEAT`;
        } else {
          currentCountDisplay.textContent = `Count: ${count}`;
        }
      }

      // 1-Measure Shift Transition Warning (Counts 1 to 4 only!)
      if (bObj.is_half_measure) {
        if (sectionTransitionCue) {
          sectionTransitionCue.textContent = bObj.transition_cue || '⚠️ 1-Measure Shift (Counts 1-4) • Next section starts on 1';
          sectionTransitionCue.classList.remove('hidden');
        }
        if (countsRowWrapper) {
          countsRowWrapper.classList.add('is-half-measure-active');
          countsRowWrapper.classList.remove('is-transition-warn');
        }
        if (currentSectionBadge) {
          currentSectionBadge.textContent = '1-Measure Break (1-4)';
        }
        // Mute counts 5, 6, 7, 8 visually!
        beatCircles.forEach((c) => {
          const cNum = parseInt(c.dataset.count, 10);
          if (cNum >= 5) {
            c.classList.add('muted-half-measure');
          } else {
            c.classList.remove('muted-half-measure');
          }
        });
      } else if (bObj.warn_phase_shift && bObj.transition_cue) {
        if (sectionTransitionCue) {
          sectionTransitionCue.textContent = bObj.transition_cue;
          sectionTransitionCue.classList.remove('hidden');
        }
        if (countsRowWrapper) {
          countsRowWrapper.classList.remove('is-half-measure-active');
          countsRowWrapper.classList.add('is-transition-warn');
        }
        beatCircles.forEach((c) => c.classList.remove('muted-half-measure'));
      } else {
        if (sectionTransitionCue) {
          sectionTransitionCue.classList.add('hidden');
        }
        if (countsRowWrapper) {
          countsRowWrapper.classList.remove('is-half-measure-active', 'is-transition-warn');
        }
        beatCircles.forEach((c) => c.classList.remove('muted-half-measure'));
      }

      // Update active count indicator
      beatCircles.forEach((c) => {
        const cNum = parseInt(c.dataset.count, 10);
        if (cNum === count) {
          c.classList.add('active');
        } else {
          c.classList.remove('active');
        }
      });

      // Metronome Click (Accent on Count 1, and Count 5 if not in a 4-count half-measure)
      const isAccent = bObj.is_downbeat || (!bObj.is_half_measure && count === 5);
      playClick(isAccent);
    }
  }
}

// Drag across multiple sections on timeline to loop a contiguous range
window.addEventListener('mousemove', (e) => {
  if (!timelineDragState.active) return;
  const hoverIdx = getTimelineSectionIdxAtClientX(e.clientX);
  if (hoverIdx >= 0 && hoverIdx !== timelineDragState.startIdx) {
    timelineDragState.movedAcrossSections = true;
  }
  const movedEnough = Math.abs(e.clientX - timelineDragState.startX) > 6 || timelineDragState.movedAcrossSections;
  if (movedEnough && hoverIdx >= 0) {
    timelineDragState.currentIdx = hoverIdx;
    const minIdx = Math.min(timelineDragState.startIdx, timelineDragState.currentIdx);
    const maxIdx = Math.max(timelineDragState.startIdx, timelineDragState.currentIdx);
    updateTimelineDragPreview(minIdx, maxIdx);
  }
});

window.addEventListener('mouseup', () => {
  if (!timelineDragState.active) return;
  const { startIdx, currentIdx, movedAcrossSections } = timelineDragState;
  timelineDragState.active = false;
  timelineDragState.movedAcrossSections = false;
  updateTimelineDragPreview(-1, -1);

  if (startIdx >= 0 && currentIdx >= 0 && (currentIdx !== startIdx || movedAcrossSections)) {
    suppressNextTimelineClick = true;
    setTimeout(() => {
      suppressNextTimelineClick = false;
    }, 60);
    loopSectionsRange(startIdx, currentIdx);
  }
});

// Click Structure Timeline Background to Seek: Cancels loop if clicking outside!
if (structureTimeline) {
  structureTimeline.addEventListener('click', (e) => {
    if (suppressNextTimelineClick) {
      suppressNextTimelineClick = false;
      return;
    }
    const rect = structureTimeline.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    const totalSec = getSongTotalSeconds();
    const targetSec = pct * totalSec;

    // If outside active loop, cancel loop and jump!
    if (activeLoop) {
      const targetMs = targetSec * 1000;
      if (targetMs < activeLoop.startMs - 250 || targetMs >= activeLoop.endMs + 200) {
        clearActiveLoop();
      }
    }

    seekTo(targetSec, false);
  });
}

// Primary Control Deck Buttons
if (playPauseBtn) playPauseBtn.addEventListener('click', togglePlayPause);
if (videoClickOverlay) videoClickOverlay.addEventListener('click', togglePlayPause);
if (prevSectionBtn) prevSectionBtn.addEventListener('click', rewindOrPrevSection);
if (nextSectionBtn) nextSectionBtn.addEventListener('click', nextSection);
if (skipBackBtn) {
  skipBackBtn.addEventListener('click', () => {
    if (ytPlayer && ytPlayer.getCurrentTime) seekTo(Math.max(0, ytPlayer.getCurrentTime() - 5));
  });
}
if (skipForwardBtn) {
  skipForwardBtn.addEventListener('click', () => {
    if (ytPlayer && ytPlayer.getCurrentTime) seekTo(ytPlayer.getCurrentTime() + 5);
  });
}
if (mirrorToggleBtn) {
  mirrorToggleBtn.addEventListener('click', () => toggleMirror());
}
if (mirrorStatusTag) {
  mirrorStatusTag.addEventListener('click', () => toggleMirror());
}
if (loopToggleBtn) {
  loopToggleBtn.addEventListener('click', () => {
    if (activeLoop) {
      clearActiveLoop();
    } else {
      const curSec = getCurrentSection();
      if (curSec) {
        loopSection(curSec);
      } else if (currentSongData && currentSongData.major_markers && currentSongData.major_markers.length > 0) {
        loopSection(currentSongData.major_markers[0]);
      }
    }
  });
}
if (loopStatusBadge) {
  loopStatusBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    clearActiveLoop();
  });
}

if (muteBtn) {
  muteBtn.addEventListener('click', () => {
    if (!ytPlayer) return;
    if (ytPlayer.isMuted()) {
      ytPlayer.unMute();
      muteBtn.innerHTML = kcIcon('volume', 'kc-icon-md');
    } else {
      ytPlayer.mute();
      muteBtn.innerHTML = kcIcon('volume-x', 'kc-icon-md');
    }
  });
}

if (volumeSlider) {
  volumeSlider.addEventListener('input', (e) => {
    if (ytPlayer && ytPlayer.setVolume) {
      ytPlayer.setVolume(e.target.value);
      if (e.target.value == 0) {
        if (muteBtn) muteBtn.innerHTML = kcIcon('volume-x', 'kc-icon-md');
      } else {
        if (muteBtn) muteBtn.innerHTML = kcIcon('volume', 'kc-icon-md');
      }
    }
  });
}

function updateFullscreenButtonState() {
  if (!fullscreenBtn) return;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  const isFs = Boolean(fsEl && (fsEl === videoCard || fsEl === videoWrapper));
  fullscreenBtn.classList.toggle('active', isFs);
  fullscreenBtn.setAttribute('aria-pressed', String(isFs));
  fullscreenBtn.title = isFs ? 'Exit Fullscreen Studio (F)' : 'Toggle Fullscreen Studio (F)';
}

function toggleFullscreen() {
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (!fsEl) {
    const target = videoCard || videoWrapper;
    if (!target) return;
    const req = target.requestFullscreen || target.webkitRequestFullscreen;
    if (typeof req === 'function') {
      Promise.resolve(req.call(target)).catch((err) => console.log(err));
    }
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (typeof exit === 'function') {
      Promise.resolve(exit.call(document)).catch((err) => console.log(err));
    }
  }
}

if (fullscreenBtn) {
  fullscreenBtn.addEventListener('click', () => toggleFullscreen());
}
document.addEventListener('fullscreenchange', updateFullscreenButtonState);
document.addEventListener('webkitfullscreenchange', updateFullscreenButtonState);

// Continuous Seek Slider Input
if (seekBar) {
  seekBar.addEventListener('input', () => {
    isSeeking = true;
    const totalSec = getSongTotalSeconds();
    const sec = (seekBar.value / 100) * totalSec;
    if (currentTimeLabel) currentTimeLabel.textContent = formatTime(sec);
  });

  seekBar.addEventListener('change', () => {
    isSeeking = false;
    const totalSec = getSongTotalSeconds();
    const targetSec = (seekBar.value / 100) * totalSec;

    // If outside active loop, cancel loop and jump!
    if (activeLoop) {
      const targetMs = targetSec * 1000;
      if (targetMs < activeLoop.startMs - 250 || targetMs >= activeLoop.endMs + 200) {
        clearActiveLoop();
      }
    }

    seekTo(targetSec, false);
  });
}

// Playback Speed Selector
speedButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    speedButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const speed = parseFloat(btn.dataset.speed);
    if (ytPlayer && ytPlayer.setPlaybackRate) {
      ytPlayer.setPlaybackRate(speed);
    }
  });
});

// Export Dropdown Menu & Action Buttons
function closeExportMenu(restoreFocus = false) {
  if (!exportDropdownMenu || !exportMenuBtn) return;
  exportDropdownMenu.classList.add('hidden');
  exportMenuBtn.setAttribute('aria-expanded', 'false');
  if (restoreFocus) exportMenuBtn.focus();
}

function toggleExportMenu(forceState) {
  if (!exportDropdownMenu || !exportMenuBtn) return;
  const isHidden = exportDropdownMenu.classList.contains('hidden');
  const shouldOpen = typeof forceState === 'boolean' ? forceState : isHidden;
  exportDropdownMenu.classList.toggle('hidden', !shouldOpen);
  exportMenuBtn.setAttribute('aria-expanded', String(shouldOpen));
}

if (exportMenuBtn && exportDropdownMenu) {
  exportMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleExportMenu();
  });

  exportDropdownMenu.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  document.addEventListener('click', (e) => {
    if (exportDropdownWrapper && !exportDropdownWrapper.contains(e.target)) {
      closeExportMenu(false);
    }
  });
}

if (exportCsvBtn) {
  exportCsvBtn.addEventListener('click', () => {
    closeExportMenu(false);
    exportCurrentSongCsv();
  });
}
if (exportJsonBtn) {
  exportJsonBtn.addEventListener('click', () => {
    closeExportMenu(false);
    exportCurrentSongJson();
  });
}

// Keyboard Shortcuts: Space (Play/Pause), M (Mirror), L (Loop), Arrows (Seek / Picker Nav), / or Cmd/Ctrl+K (Search), ? (Shortcuts), Esc (Close Picker/Menu)
window.addEventListener('keydown', (e) => {
  const isTextInput =
    e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable);

  // Toggle Keyboard Shortcuts modal via ? outside text fields
  if (e.key === '?' && !isTextInput && !e.metaKey && !e.ctrlKey && !e.altKey && shortcutsDialog) {
    if (shortcutsDialog.open) {
      e.preventDefault();
      shortcutsDialog.close();
      return;
    }
    if (!document.querySelector('dialog[open]')) {
      e.preventDefault();
      shortcutsDialog.showModal();
      return;
    }
  }

  // Let native modal <dialog> elements handle their own keyboard interactions (including Esc)
  if (document.querySelector('dialog[open]')) {
    return;
  }

  // Export dropdown menu Escape & vertical arrow navigation
  if (exportDropdownMenu && !exportDropdownMenu.classList.contains('hidden')) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeExportMenu(true);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = Array.from(exportDropdownMenu.querySelectorAll('[role="menuitem"]'));
      if (items.length > 0) {
        e.preventDefault();
        const curIdx = items.indexOf(document.activeElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + items.length) % items.length;
        items[nextIdx].focus();
        return;
      }
    }
  }

  // If Esc pressed anywhere, close picker if open
  if (e.code === 'Escape' && isPickerOpen) {
    e.preventDefault();
    closeChoreoPicker();
    if (choreoPickerBtn) choreoPickerBtn.focus();
    return;
  }

  // Arrow & Enter navigation while Explorer Popup is open (even when #pickerSearchInput is focused)
  if (isPickerOpen) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter') {
      if (navigateChoreoPicker(e.key)) {
        e.preventDefault();
        return;
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const inSearch = e.target === pickerSearchInput;
      const val = pickerSearchInput ? pickerSearchInput.value : '';
      const caretEditing =
        inSearch &&
        val.length > 0 &&
        ((e.key === 'ArrowLeft' && pickerSearchInput.selectionStart > 0) ||
          (e.key === 'ArrowRight' && pickerSearchInput.selectionStart < val.length));
      if (!caretEditing && navigateChoreoPicker(e.key)) {
        e.preventDefault();
        return;
      }
    }
  }

  // Quick jump to search with / or Cmd+K (macOS) / Ctrl+K (Windows/Linux)
  const isCmdOrCtrlK = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k';
  if (isCmdOrCtrlK) {
    e.preventDefault();
    if (isPickerOpen) {
      closeChoreoPicker();
      if (choreoPickerBtn) choreoPickerBtn.focus();
    } else {
      openChoreoPicker(true);
    }
    return;
  }

  if (e.key === '/' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'SELECT') {
    e.preventDefault();
    if (currentViewMode === 'home' && homeActiveTab !== 'favorites' && homeSearchInput) {
      homeSearchInput.focus();
      homeSearchInput.select();
    } else if (currentViewMode === 'home' && homeActiveTab === 'favorites' && favSearchInput) {
      favSearchInput.focus();
      favSearchInput.select();
    } else {
      openChoreoPicker(true);
    }
    return;
  }

  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (currentViewMode !== 'studio') return;

  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayPause();
  } else if (e.code === 'KeyM') {
    toggleMirror();
  } else if (e.code === 'KeyF') {
    e.preventDefault();
    toggleFullscreen();
  } else if (e.code === 'KeyL') {
    if (activeLoop) {
      clearActiveLoop();
    } else {
      const curSec = getCurrentSection();
      if (curSec) loopSection(curSec);
    }
  } else if (e.code === 'KeyI') {
    toggleLeadIn();
  } else if (e.code === 'KeyC') {
    if (metronomeToggle) metronomeToggle.click();
  } else if (e.code === 'Minus' || e.code === 'Equal') {
    const btns = Array.from(speedButtons);
    if (btns.length > 0) {
      e.preventDefault();
      const curIdx = Math.max(0, btns.findIndex((b) => b.classList.contains('active')));
      const nextIdx = Math.max(0, Math.min(btns.length - 1, curIdx + (e.code === 'Equal' ? 1 : -1)));
      btns[nextIdx].click();
    }
  } else if (e.code === 'Digit0') {
    e.preventDefault();
    clearActiveLoop();
    seekTo(0, false);
  } else if (e.code === 'BracketLeft') {
    e.preventDefault();
    rewindOrPrevSection();
  } else if (e.code === 'BracketRight') {
    e.preventDefault();
    nextSection();
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault();
    if (ytPlayer && ytPlayer.getCurrentTime) seekTo(Math.max(0, ytPlayer.getCurrentTime() - 5));
  } else if (e.code === 'ArrowRight') {
    e.preventDefault();
    if (ytPlayer && ytPlayer.getCurrentTime) seekTo(ytPlayer.getCurrentTime() + 5);
  }
});

// ============================================================
// Platform-Aware Shortcuts (⌘K on macOS, Ctrl+K on Win/Linux)
// ============================================================
function initPlatformShortcutsUI() {
  const badgeHtml = IS_MAC_OS ? '<span class="kbd-cmd-sym">⌘</span>K' : 'Ctrl+K';
  if (pickerShortcutBadge) {
    pickerShortcutBadge.innerHTML = badgeHtml;
  }
  if (pickerFooterShortcutKbd) {
    pickerFooterShortcutKbd.innerHTML = badgeHtml;
  }
  if (shortcutsPickerKbd) {
    shortcutsPickerKbd.innerHTML = badgeHtml;
  }
  if (choreoPickerBtn) {
    choreoPickerBtn.title = `Click to browse artists and songs (${PRIMARY_SHORTCUT_LABEL})`;
  }
}

// ============================================================
// Confirmation Dialog Helper (Native <dialog> for destructive actions)
// ============================================================
let activeConfirmResolve = null;

function openConfirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Delete' } = {}) {
  if (!confirmActionDialog) {
    return Promise.resolve(window.confirm(message || title));
  }
  if (confirmActionTitle) confirmActionTitle.textContent = title;
  if (confirmActionMessage) confirmActionMessage.textContent = message;
  if (confirmActionOkBtn) confirmActionOkBtn.textContent = confirmText;

  return new Promise((resolve) => {
    activeConfirmResolve = resolve;

    const cleanup = (result) => {
      if (confirmActionOkBtn) confirmActionOkBtn.onclick = null;
      if (confirmActionCancelBtn) confirmActionCancelBtn.onclick = null;
      confirmActionDialog.onclose = null;
      if (activeConfirmResolve) {
        const fn = activeConfirmResolve;
        activeConfirmResolve = null;
        fn(result);
      }
    };

    if (confirmActionOkBtn) {
      confirmActionOkBtn.onclick = () => {
        confirmActionDialog.close('confirm');
      };
    }
    if (confirmActionCancelBtn) {
      confirmActionCancelBtn.onclick = () => {
        confirmActionDialog.close('cancel');
      };
    }
    confirmActionDialog.onclose = () => {
      cleanup(confirmActionDialog.returnValue === 'confirm');
    };

    confirmActionDialog.returnValue = '';
    confirmActionDialog.showModal();
  });
}

// ============================================================
// Homepage Search Autocomplete (Songs, Acronyms, Artists, Choreographers)
// ============================================================
function initHomeAutocomplete() {
  if (!homeSearchInput || !homeSearchAutocomplete) return;

  homeSearchInput.addEventListener('input', () => {
    homeAutocompleteActiveIdx = -1;
    renderHomeAutocomplete();
  });

  homeSearchInput.addEventListener('focus', () => {
    if ((homeSearchInput.value || '').trim()) {
      renderHomeAutocomplete();
    }
  });

  homeSearchInput.addEventListener('keydown', (e) => {
    const isOpen = !homeSearchAutocomplete.classList.contains('hidden');
    if (!isOpen || homeAutocompleteItems.length === 0) {
      if (e.key === 'Escape') {
        closeHomeAutocomplete();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      homeAutocompleteActiveIdx = (homeAutocompleteActiveIdx + 1) % homeAutocompleteItems.length;
      updateHomeAutocompleteHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      homeAutocompleteActiveIdx =
        homeAutocompleteActiveIdx <= 0 ? homeAutocompleteItems.length - 1 : homeAutocompleteActiveIdx - 1;
      updateHomeAutocompleteHighlight();
    } else if (e.key === 'Enter') {
      if (homeAutocompleteActiveIdx >= 0 && homeAutocompleteItems[homeAutocompleteActiveIdx]) {
        e.preventDefault();
        homeAutocompleteItems[homeAutocompleteActiveIdx].onSelect();
        closeHomeAutocomplete();
      } else {
        closeHomeAutocomplete();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeHomeAutocomplete();
    }
  });

  document.addEventListener('click', (e) => {
    if (homeSearchWrap && !homeSearchWrap.contains(e.target)) {
      closeHomeAutocomplete();
    }
  });
}

function closeHomeAutocomplete() {
  if (!homeSearchAutocomplete) return;
  homeSearchAutocomplete.classList.add('hidden');
  homeAutocompleteItems = [];
  homeAutocompleteActiveIdx = -1;
  if (homeSearchInput) homeSearchInput.setAttribute('aria-expanded', 'false');
}

function updateHomeAutocompleteHighlight() {
  if (!homeSearchAutocomplete) return;
  const els = homeSearchAutocomplete.querySelectorAll('.ac-item');
  els.forEach((el, idx) => {
    const active = idx === homeAutocompleteActiveIdx;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-selected', String(active));
    if (active) el.scrollIntoView({ block: 'nearest' });
  });
}

function renderHomeAutocomplete() {
  if (!homeSearchInput || !homeSearchAutocomplete) return;
  const rawQ = (homeSearchInput.value || '').trim();
  if (!rawQ) {
    closeHomeAutocomplete();
    return;
  }

  const qNorm = normalizeSearchText(rawQ);
  const qTokens = qNorm.split(' ').filter(Boolean);
  const homeSongs = getHomepageSongs();
  const homeArtists = getHomepageArtists();

  const songMatches = homeSongs
    .filter((s) => matchesLiberalSearch(s, rawQ))
    .sort(
      (a, b) =>
        scoreLiberalSearchMatch(b, rawQ) - scoreLiberalSearchMatch(a, rawQ) ||
        (b.dance_practice_recent_daily_views || 0) - (a.dance_practice_recent_daily_views || 0) ||
        (b.dance_practice_views || 0) - (a.dance_practice_views || 0)
    );

  const artistMatches = homeArtists
    .filter((a) => {
      const aNorm = normalizeSearchText(`${a.name} ${a.korean_name || ''} ${ARTIST_SEARCH_ALIASES[(a.name || '').toLowerCase()] || ''}`);
      const aAcr = new Set(buildAcronymsForNormalized(normalizeSearchText(a.name)));
      return qTokens.every((t) => aNorm.includes(t) || aAcr.has(t));
    })
    .slice(0, 3);

  const choreoMatches = catalogChoreographers
    .filter((ch) => {
      const corpus = normalizeSearchText(
        [ch.name, ch.korean_name || '', ...(ch.aliases || []), ...(ch.crews || [])].join(' ')
      );
      return qTokens.every((t) => corpus.includes(t));
    })
    .slice(0, 4);

  if (songMatches.length === 0 && artistMatches.length === 0 && choreoMatches.length === 0) {
    closeHomeAutocomplete();
    return;
  }

  homeSearchAutocomplete.innerHTML = '';
  homeAutocompleteItems = [];
  const topSongs = songMatches.slice(0, 6);

  if (topSongs.length > 0) {
    const titleEl = document.createElement('div');
    titleEl.className = 'ac-section-title';
    titleEl.textContent = 'Choreographies';
    homeSearchAutocomplete.appendChild(titleEl);

    topSongs.forEach((song) => {
      const thumbChain = getYoutubeThumbChain(song, 'picker');
      const thumbUrl = thumbChain[0] || '';
      const titleAcr = new Set(buildAcronymsForNormalized(normalizeSearchText(song.title || '')));
      const isAcronymHit = qTokens.some((t) => titleAcr.has(t) && !normalizeSearchText(song.title || '').includes(t));
      const dateStr = formatSongReleaseDate(song);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ac-item';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      btn.innerHTML = `
        ${thumbUrl ? `<img class="ac-thumb" src="${thumbUrl}" alt="" loading="lazy" />` : ''}
        <div class="ac-meta">
          <span class="ac-title">${escapeHtml(song.title)}</span>
          <span class="ac-sub">${escapeHtml(song.artist)}${song.artist_korean ? ` · ${escapeHtml(song.artist_korean)}` : ''}${dateStr ? ` · ${escapeHtml(dateStr)}` : ''}</span>
        </div>
        ${isAcronymHit ? '<span class="ac-badge is-acronym">ACRONYM</span>' : (song.bpm ? `<span class="ac-badge">${Math.round(song.bpm)} BPM</span>` : '')}
      `;
      applyThumbFallbackHandlers(btn.querySelector('.ac-thumb'), thumbChain);
      const onSelect = () => openSongInStudio(song.id);
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onSelect();
        closeHomeAutocomplete();
      });
      homeAutocompleteItems.push({ el: btn, onSelect });
      homeSearchAutocomplete.appendChild(btn);
    });
  }

  if (artistMatches.length > 0) {
    const titleEl = document.createElement('div');
    titleEl.className = 'ac-section-title';
    titleEl.textContent = 'Artists';
    homeSearchAutocomplete.appendChild(titleEl);

    artistMatches.forEach((a) => {
      const imgUrl = shrinkWikimediaThumb(a.image, 120);
      const initials = (a.name || 'KP').slice(0, 2).toUpperCase();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ac-item';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      btn.innerHTML = `
        ${imgUrl ? `<img class="ac-avatar" src="${escapeHtml(imgUrl)}" alt="" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><span class="ac-avatar-fallback" style="display:none;">${escapeHtml(initials)}</span>` : `<span class="ac-avatar-fallback">${escapeHtml(initials)}</span>`}
        <div class="ac-meta">
          <span class="ac-title">${escapeHtml(a.name)}${a.korean_name ? ` · ${escapeHtml(a.korean_name)}` : ''}</span>
          <span class="ac-sub">${escapeHtml(a.agency || 'K-Pop')}</span>
        </div>
        <span class="ac-badge">${a.song_count} choreos</span>
      `;
      const onSelect = () => {
        selectArtistOnHome(a.id, true);
      };
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onSelect();
        closeHomeAutocomplete();
      });
      homeAutocompleteItems.push({ el: btn, onSelect });
      homeSearchAutocomplete.appendChild(btn);
    });
  }

  if (choreoMatches.length > 0) {
    const titleEl = document.createElement('div');
    titleEl.className = 'ac-section-title';
    titleEl.textContent = 'Choreographers';
    homeSearchAutocomplete.appendChild(titleEl);

    choreoMatches.forEach((ch) => {
      const imgUrl = shrinkWikimediaThumb(ch.image, 120);
      const initials = (ch.name || 'CH').slice(0, 2).toUpperCase();
      const vidCount = (ch.video_works || []).length;
      const totalCred = ch.total_credits || vidCount;
      const subParts = [ch.country || '', (ch.crews || [])[0] || ''].filter(Boolean).join(' · ') || 'Choreographer Profile';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ac-item';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      btn.innerHTML = `
        ${imgUrl ? `<img class="ac-avatar" src="${escapeHtml(imgUrl)}" alt="" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><span class="ac-avatar-fallback" style="display:none;">${escapeHtml(initials)}</span>` : `<span class="ac-avatar-fallback">${escapeHtml(initials)}</span>`}
        <div class="ac-meta">
          <span class="ac-title">${escapeHtml(ch.name)}${ch.korean_name ? ` · ${escapeHtml(ch.korean_name)}` : ''}</span>
          <span class="ac-sub">${escapeHtml(subParts)}</span>
        </div>
        <span class="ac-badge">${vidCount > 0 ? `${vidCount} ${vidCount === 1 ? 'dance' : 'dances'}` : `${totalCred} ${totalCred === 1 ? 'credit' : 'credits'}`}</span>
      `;
      const onSelect = () => {
        selectChoreographerOnHome(ch.id, true);
      };
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        onSelect();
        closeHomeAutocomplete();
      });
      homeAutocompleteItems.push({ el: btn, onSelect });
      homeSearchAutocomplete.appendChild(btn);
    });
  }

  const footer = document.createElement('div');
  footer.className = 'ac-footer';
  footer.innerHTML = `<span>↑↓ Navigate · ↵ Select · ESC Close</span><span>${songMatches.length} total matches</span>`;
  homeSearchAutocomplete.appendChild(footer);

  homeSearchAutocomplete.classList.remove('hidden');
  homeSearchInput.setAttribute('aria-expanded', 'true');
  updateHomeAutocompleteHighlight();
}

// ============================================================
// Left Rail (Studio: Recently Viewed & Favorites Tabs, Open by Default, Minimizable)
// ============================================================
const MAX_RECENT_SONGS = 10;

function loadRecentViewedState() {
  try {
    const rawIds = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
    if (Array.isArray(rawIds)) {
      recentSongIds = rawIds
        .filter((id) => typeof id === 'string' && Boolean(catalogSongs[id]))
        .slice(0, MAX_RECENT_SONGS);
    } else {
      recentSongIds = [];
    }
  } catch (e) {
    recentSongIds = [];
  }

  try {
    // Open by default on desktop; collapsed by default on mobile so video + controls lead
    const savedLeft = localStorage.getItem(STUDIO_LEFT_COLLAPSED_KEY);
    if (savedLeft === '1' || savedLeft === '0') {
      isStudioLeftCollapsed = savedLeft === '1';
    } else {
      isStudioLeftCollapsed = isMobileViewport();
    }
  } catch (e) {
    isStudioLeftCollapsed = isMobileViewport();
  }
}

function saveRecentViewedState() {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentSongIds));
    localStorage.setItem(STUDIO_LEFT_COLLAPSED_KEY, isStudioLeftCollapsed ? '1' : '0');
  } catch (e) {
    // Ignore storage quota / privacy mode errors
  }
}

function switchStudioLeftTab(tabName) {
  studioLeftActiveTab = tabName === 'favorites' ? 'favorites' : 'recent';
  const isRecent = studioLeftActiveTab === 'recent';
  if (studioLeftTabRecentBtn) {
    studioLeftTabRecentBtn.classList.toggle('active', isRecent);
    studioLeftTabRecentBtn.setAttribute('aria-selected', String(isRecent));
  }
  if (studioLeftTabFavBtn) {
    studioLeftTabFavBtn.classList.toggle('active', !isRecent);
    studioLeftTabFavBtn.setAttribute('aria-selected', String(!isRecent));
  }
  if (studioLeftRecentPanel) studioLeftRecentPanel.classList.toggle('hidden', !isRecent);
  if (studioLeftFavPanel) studioLeftFavPanel.classList.toggle('hidden', isRecent);
  if (!isRecent) {
    renderStudioLeftFavs();
  }
}

function initRecentViewed() {
  loadRecentViewedState();

  if (studioLeftTabRecentBtn) {
    studioLeftTabRecentBtn.addEventListener('click', () => switchStudioLeftTab('recent'));
  }
  if (studioLeftTabFavBtn) {
    studioLeftTabFavBtn.addEventListener('click', () => switchStudioLeftTab('favorites'));
  }
  if (studioLeftCollapseBtn) {
    studioLeftCollapseBtn.addEventListener('click', () => {
      isStudioLeftCollapsed = true;
      saveRecentViewedState();
      syncStudioWorkspaceRailClasses();
    });
  }
  if (studioLeftExpandBtn) {
    studioLeftExpandBtn.addEventListener('click', () => {
      isStudioLeftCollapsed = false;
      saveRecentViewedState();
      syncStudioWorkspaceRailClasses();
    });
  }
  if (studioLeftFavFolderSelect) {
    studioLeftFavFolderSelect.addEventListener('change', (e) => {
      studioLeftFavFolder = e.target.value || 'all';
      renderStudioLeftFavs();
    });
  }
  if (studioLeftManageFavsBtn) {
    studioLeftManageFavsBtn.addEventListener('click', () => {
      showHomeView(true, 'favorites');
    });
  }

  switchStudioLeftTab(studioLeftActiveTab);
  renderRecentViewedBar();
  renderStudioLeftFavs();
}

function recordRecentlyViewed(songId) {
  if (!songId || !catalogSongs[songId]) return;
  recentSongIds = [songId, ...recentSongIds.filter((id) => id !== songId)].slice(0, MAX_RECENT_SONGS);
  saveRecentViewedState();
  renderRecentViewedBar();
}

function removeRecentSong(songId) {
  recentSongIds = recentSongIds.filter((id) => id !== songId);
  saveRecentViewedState();
  renderRecentViewedBar();
}

let mobileStudioDockOpen = false;
let mobileStudioDockTab = 'recent'; // 'recent' | 'favorites' | 'notes' | 'fix'
let mobileStudioDockBound = false;

function initMobileStudioDock() {
  if (mobileStudioDockBound || !studioMobileDock) return;
  mobileStudioDockBound = true;

  studioMobileDock.querySelectorAll('[data-mobile-dock-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.mobileDockTab || 'recent';
      if (mobileStudioDockOpen && mobileStudioDockTab === tab) {
        mobileStudioDockOpen = false;
      } else {
        mobileStudioDockTab = tab;
        mobileStudioDockOpen = true;
      }
      syncStudioWorkspaceRailClasses();
    });
  });

  if (studioMobileDockCloseBtn) {
    studioMobileDockCloseBtn.addEventListener('click', () => {
      mobileStudioDockOpen = false;
      syncStudioWorkspaceRailClasses();
    });
  }
}

function syncStudioWorkspaceRailClasses() {
  if (!studioView) return;

  if (isMobileViewport()) {
    const showLeft = mobileStudioDockOpen && (mobileStudioDockTab === 'recent' || mobileStudioDockTab === 'favorites');
    const showRight = mobileStudioDockOpen && (mobileStudioDockTab === 'notes' || mobileStudioDockTab === 'fix');

    studioView.classList.toggle('no-left-rail', !showLeft);
    studioView.classList.toggle('no-right-rail', !showRight);
    if (studioRecentRail) studioRecentRail.classList.toggle('hidden', !showLeft);
    if (studioRightRail) studioRightRail.classList.toggle('hidden', !showRight);
    if (studioLeftExpandBtn) studioLeftExpandBtn.classList.add('hidden');
    if (studioRightExpandBtn) studioRightExpandBtn.classList.add('hidden');

    if (studioMobileDock) {
      studioMobileDock.classList.toggle('is-open', mobileStudioDockOpen);
      studioMobileDock.querySelectorAll('[data-mobile-dock-tab]').forEach((btn) => {
        const active = mobileStudioDockOpen && btn.dataset.mobileDockTab === mobileStudioDockTab;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }
    if (studioMobileDockCloseBtn) {
      studioMobileDockCloseBtn.classList.toggle('hidden', !mobileStudioDockOpen);
    }

    if (showLeft) {
      switchStudioLeftTab(mobileStudioDockTab);
    } else if (showRight) {
      switchStudioRightTab(mobileStudioDockTab);
    }

    if (currentViewMode === 'studio') {
      requestAnimationFrame(() => {
        renderTimeline();
        renderSeekBarTicks();
      });
    }
    return;
  }

  studioView.classList.toggle('no-left-rail', isStudioLeftCollapsed);
  studioView.classList.toggle('no-right-rail', isStudioRightCollapsed);
  if (studioRecentRail) studioRecentRail.classList.toggle('hidden', isStudioLeftCollapsed);
  if (studioLeftExpandBtn) {
    studioLeftExpandBtn.classList.toggle('hidden', !isStudioLeftCollapsed || currentViewMode !== 'studio');
  }
  if (studioRightRail) studioRightRail.classList.toggle('hidden', isStudioRightCollapsed);
  if (studioRightExpandBtn) {
    studioRightExpandBtn.classList.toggle('hidden', !isStudioRightCollapsed || currentViewMode !== 'studio');
  }
  if (currentViewMode === 'studio') {
    requestAnimationFrame(() => {
      renderTimeline();
      renderSeekBarTicks();
    });
  }
}

function renderRecentViewedBar() {
  syncStudioWorkspaceRailClasses();
  if (!studioRecentRail || !recentViewedChips) return;
  const validIds = recentSongIds.filter((id) => Boolean(catalogSongs[id]));
  recentViewedChips.innerHTML = '';

  if (validIds.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'studio-left-empty';
    empty.textContent = 'Choreographies you open in Studio will appear here for quick switching.';
    recentViewedChips.appendChild(empty);
    return;
  }

  validIds.forEach((songId) => {
    const song = catalogSongs[songId];
    if (!song) return;

    const card = document.createElement('div');
    const isActive = currentViewMode === 'studio' && currentSongId === songId;
    card.className = `recent-rail-card${isActive ? ' is-active' : ''}`;

    const thumbChain = getYoutubeThumbChain(song, 'picker');
    const thumbUrl = thumbChain[0] || '';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'recent-rail-open';
    openBtn.title = `Open ${song.artist} — ${song.title}`;
    openBtn.innerHTML = `
      ${thumbUrl ? `<img class="recent-rail-thumb" src="${thumbUrl}" alt="" loading="lazy" />` : ''}
      <div class="recent-rail-info">
        <span class="recent-rail-title">${escapeHtml(song.title)}</span>
        <span class="recent-rail-artist">${escapeHtml(song.artist)}</span>
      </div>
    `;
    applyThumbFallbackHandlers(openBtn.querySelector('.recent-rail-thumb'), thumbChain);
    openBtn.addEventListener('click', () => openSongInStudio(songId));

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'recent-rail-remove';
    removeBtn.title = `Remove ${song.title}`;
    removeBtn.setAttribute('aria-label', `Remove ${song.title} from recently viewed`);
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeRecentSong(songId);
    });

    card.appendChild(openBtn);
    card.appendChild(removeBtn);
    recentViewedChips.appendChild(card);
  });
}

function renderStudioLeftFavs() {
  const validFavs = (favoritesState && Array.isArray(favoritesState.items) ? favoritesState.items : []).filter((it) =>
    Boolean(catalogSongs[it.songId])
  );
  const folders = favoritesState && Array.isArray(favoritesState.folders) ? favoritesState.folders : [];

  if (studioLeftFavCount) {
    studioLeftFavCount.textContent = String(validFavs.length);
    studioLeftFavCount.classList.toggle('hidden', validFavs.length === 0);
  }
  if (studioMobileFavCount) {
    studioMobileFavCount.textContent = String(validFavs.length);
    studioMobileFavCount.classList.toggle('hidden', validFavs.length === 0);
  }

  if (!studioLeftFavList) return;

  // Populate optional folder filter dropdown when user has created folders
  if (studioLeftFavFolderRow && studioLeftFavFolderSelect) {
    if (folders.length > 0) {
      studioLeftFavFolderRow.classList.remove('hidden');
      const folderIds = new Set(folders.map((f) => f.id));
      if (studioLeftFavFolder !== 'all' && studioLeftFavFolder !== 'ungrouped' && !folderIds.has(studioLeftFavFolder)) {
        studioLeftFavFolder = 'all';
      }

      const ungroupedCount = validFavs.filter((it) => !it.folderId || !folderIds.has(it.folderId)).length;
      const optionsHtml = [
        `<option value="all">⭐ All Favorites (${validFavs.length})</option>`,
        `<option value="ungrouped">📥 Ungrouped (${ungroupedCount})</option>`,
        ...folders.map((f) => {
          const cnt = validFavs.filter((it) => it.folderId === f.id).length;
          return `<option value="${escapeHtml(f.id)}">${escapeHtml(f.emoji)} ${escapeHtml(f.name)} (${cnt})</option>`;
        })
      ].join('');
      studioLeftFavFolderSelect.innerHTML = optionsHtml;
      studioLeftFavFolderSelect.value = studioLeftFavFolder;
    } else {
      studioLeftFavFolderRow.classList.add('hidden');
      studioLeftFavFolder = 'all';
    }
  }

  // Filter items according to selected folder
  let displayItems = validFavs;
  if (studioLeftFavFolder === 'ungrouped') {
    displayItems = validFavs.filter((it) => !it.folderId);
  } else if (studioLeftFavFolder !== 'all') {
    displayItems = validFavs.filter((it) => it.folderId === studioLeftFavFolder);
  }

  studioLeftFavList.innerHTML = '';

  if (validFavs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'studio-left-empty';
    empty.textContent = 'No favorites yet. Click ☆ Favorite in the top bar to save routines here.';
    studioLeftFavList.appendChild(empty);
    return;
  }

  if (displayItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'studio-left-empty';
    empty.textContent = 'No favorites in this folder yet.';
    studioLeftFavList.appendChild(empty);
    return;
  }

  displayItems.forEach((item) => {
    const song = catalogSongs[item.songId];
    if (!song) return;

    const card = document.createElement('div');
    const isActive = currentViewMode === 'studio' && currentSongId === item.songId;
    card.className = `recent-rail-card${isActive ? ' is-active' : ''}`;

    const thumbChain = getYoutubeThumbChain(song, 'picker');
    const thumbUrl = thumbChain[0] || '';
    const labels = Array.isArray(item.labels) ? item.labels.slice(0, 3) : [];
    const labelsHtml =
      labels.length > 0
        ? `<div class="studio-left-fav-labels">${labels
            .map((lb) => `<span class="fav-label-pill color-${sanitizeLabelColor(lb.color)}">${escapeHtml(lb.text)}</span>`)
            .join('')}</div>`
        : '';
    const notePreview = item.note && item.note.trim() ? `\nNote: ${item.note.trim()}` : '';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'recent-rail-open';
    openBtn.title = `Open ${song.artist} — ${song.title}${notePreview}`;
    openBtn.innerHTML = `
      ${thumbUrl ? `<img class="recent-rail-thumb" src="${thumbUrl}" alt="" loading="lazy" />` : ''}
      <div class="recent-rail-info">
        <span class="recent-rail-title">${escapeHtml(song.title)}</span>
        <span class="recent-rail-artist">${escapeHtml(song.artist)}</span>
        ${labelsHtml}
      </div>
    `;
    applyThumbFallbackHandlers(openBtn.querySelector('.recent-rail-thumb'), thumbChain);
    openBtn.addEventListener('click', () => openSongInStudio(item.songId));

    card.appendChild(openBtn);
    studioLeftFavList.appendChild(card);
  });
}

// ============================================================
// Top-Bar Choreographer Credits + Inline Right-Rail Notes & Favorites Dock
// ============================================================
function getSongChoreographerCredits(songMeta) {
  if (!songMeta) return [];
  if (Array.isArray(songMeta.choreographer_credits) && songMeta.choreographer_credits.length > 0) {
    return songMeta.choreographer_credits.filter((c) => c && c.name && c.name.trim() && c.name !== 'Unknown');
  }
  return (songMeta.choreographers || [])
    .filter((n) => n && n.trim() && n !== 'Unknown')
    .map((name) => ({ id: '', name: name.trim(), role: 'Choreographer' }));
}

function getSongChoreographersList(songMeta) {
  return getSongChoreographerCredits(songMeta).map((c) => c.name);
}

function updateHeaderChoreoCredits(songMeta) {
  const credits = getSongChoreographerCredits(songMeta);
  if (headerSourcesBtn) {
    const hasSrc = Boolean(songMeta && songMeta.has_sources && credits.length > 0);
    headerSourcesBtn.classList.toggle('hidden', !hasSrc);
  }
  if (!headerChoreoCredits) return;
  headerChoreoCredits.innerHTML = '';
  if (credits.length === 0) {
    headerChoreoCredits.classList.add('hidden');
    return;
  }

  headerChoreoCredits.classList.remove('hidden');
  const label = document.createElement('span');
  label.className = 'header-choreo-label';
  label.textContent = 'Choreographer(s):';
  label.title = credits.length === 1 ? 'Choreographer' : 'Choreographers';
  headerChoreoCredits.appendChild(label);

  credits.forEach((cr) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'header-choreo-chip';
    const roleTag =
      cr.role && cr.role !== 'Choreographer'
        ? `<span class="header-choreo-role">${escapeHtml(cr.role)}</span>`
        : '';
    chip.innerHTML = `${escapeHtml(cr.name)}${roleTag}`;
    chip.title = `Open profile & works for ${cr.name}${cr.role ? ` (${cr.role})` : ''}`;
    chip.addEventListener('click', () => {
      openChoreographerOrSearch(cr.id, cr.name);
    });
    headerChoreoCredits.appendChild(chip);
  });
}

function switchStudioRightTab(tabName) {
  studioRightActiveTab = tabName === 'fix' ? 'fix' : 'notes';
  const isNotes = studioRightActiveTab === 'notes';
  if (studioTabNotesBtn) {
    studioTabNotesBtn.classList.toggle('active', isNotes);
    studioTabNotesBtn.setAttribute('aria-selected', String(isNotes));
  }
  if (studioTabFixBtn) {
    studioTabFixBtn.classList.toggle('active', !isNotes);
    studioTabFixBtn.setAttribute('aria-selected', String(!isNotes));
  }
  if (studioNotesPanel) studioNotesPanel.classList.toggle('hidden', !isNotes);
  if (studioFixPanel) studioFixPanel.classList.toggle('hidden', isNotes);
  if (!isNotes) renderFixWizard();
}

function initStudioHeaderControls() {
  try {
    // Right sidebar is minimized by default unless explicitly expanded ('0')
    isStudioRightCollapsed = localStorage.getItem(STUDIO_RIGHT_COLLAPSED_KEY) !== '0';
  } catch (e) {
    isStudioRightCollapsed = true;
  }

  if (headerFavBtn) {
    headerFavBtn.addEventListener('click', () => {
      if (!currentSongId) return;
      toggleFavorite(currentSongId);
    });
  }

  if (studioFavBtn) {
    studioFavBtn.addEventListener('click', () => {
      if (!currentSongId) return;
      toggleFavorite(currentSongId);
    });
  }

  if (studioTabNotesBtn) {
    studioTabNotesBtn.addEventListener('click', () => switchStudioRightTab('notes'));
  }
  if (studioTabFixBtn) {
    studioTabFixBtn.addEventListener('click', () => switchStudioRightTab('fix'));
  }

  if (studioRightCollapseBtn) {
    studioRightCollapseBtn.addEventListener('click', () => {
      isStudioRightCollapsed = true;
      try {
        localStorage.setItem(STUDIO_RIGHT_COLLAPSED_KEY, '1');
      } catch (e) {}
      syncStudioWorkspaceRailClasses();
    });
  }
  if (studioRightExpandBtn) {
    studioRightExpandBtn.addEventListener('click', () => {
      isStudioRightCollapsed = false;
      try {
        localStorage.setItem(STUDIO_RIGHT_COLLAPSED_KEY, '0');
      } catch (e) {}
      syncStudioWorkspaceRailClasses();
    });
  }

  if (studioFolderSelect) {
    studioFolderSelect.addEventListener('change', (e) => {
      if (!currentSongId || !catalogSongs[currentSongId]) return;
      const item = ensureFavoriteItem(currentSongId);
      item.folderId = e.target.value || null;
      saveFavorites();
      updateFavoriteBadges();
      flashInlineSaveStatus('Folder saved');
    });
  }

  if (studioQuickNewFolderBtn) {
    studioQuickNewFolderBtn.addEventListener('click', () => openFavFolderDialog(null));
  }

  if (studioInlineAddLabelBtn) {
    studioInlineAddLabelBtn.addEventListener('click', () => addInlineStudioLabelFromInput());
  }
  if (studioInlineLabelInput) {
    studioInlineLabelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addInlineStudioLabelFromInput();
      }
    });
  }

  if (studioInlineNoteInput) {
    studioInlineNoteInput.addEventListener('input', () => {
      if (!currentSongId || !catalogSongs[currentSongId]) return;
      if (studioInlineSaveStatus) studioInlineSaveStatus.textContent = 'Saving…';
      if (inlineNoteSaveTimer) clearTimeout(inlineNoteSaveTimer);
      inlineNoteSaveTimer = setTimeout(() => {
        persistInlineStudioNote();
      }, 320);
    });
    studioInlineNoteInput.addEventListener('blur', () => {
      if (inlineNoteSaveTimer) {
        clearTimeout(inlineNoteSaveTimer);
        inlineNoteSaveTimer = null;
        persistInlineStudioNote();
      }
    });
  }

  if (studioInlineClearNoteBtn) {
    studioInlineClearNoteBtn.addEventListener('click', async () => {
      if (!currentSongId) return;
      const item = getFavoriteItem(currentSongId);
      if (!item || !item.note.trim()) return;
      const ok = await openConfirmDialog({
        title: 'Clear practice note?',
        message: `Remove your saved practice note for "${catalogSongs[currentSongId]?.title || 'this song'}"?`,
        confirmText: 'Clear Note'
      });
      if (!ok) return;
      item.note = '';
      saveFavorites();
      renderStudioInlineNotesPanel();
      flashInlineSaveStatus('Note cleared');
    });
  }

  initMobileStudioDock();
  syncStudioWorkspaceRailClasses();
}

function flashInlineSaveStatus(text = '✓ Saved') {
  if (!studioInlineSaveStatus) return;
  studioInlineSaveStatus.textContent = text;
  setTimeout(() => {
    if (studioInlineSaveStatus && studioInlineSaveStatus.textContent === text) {
      studioInlineSaveStatus.textContent = '';
    }
  }, 1800);
}

function persistInlineStudioNote() {
  if (!currentSongId || !catalogSongs[currentSongId] || !studioInlineNoteInput) return;
  const val = studioInlineNoteInput.value.trim().slice(0, 400);
  const existing = getFavoriteItem(currentSongId);
  if (!existing && !val) {
    if (studioInlineSaveStatus) studioInlineSaveStatus.textContent = '';
    return;
  }
  const item = ensureFavoriteItem(currentSongId);
  item.note = val;
  saveFavorites();
  updateFavoriteBadges();
  if (studioInlineClearNoteBtn) {
    studioInlineClearNoteBtn.classList.toggle('hidden', !val);
  }
  flashInlineSaveStatus('✓ Saved');
}

function addInlineStudioLabel(text, color) {
  if (!currentSongId || !catalogSongs[currentSongId]) return;
  const clean = String(text || '').trim().slice(0, 24);
  if (!clean) return;
  const item = ensureFavoriteItem(currentSongId);
  if ((item.labels || []).some((lb) => lb.text.toLowerCase() === clean.toLowerCase())) return;
  if ((item.labels || []).length >= 8) return;
  item.labels.push({ text: clean, color: sanitizeLabelColor(color) });
  saveFavorites();
  updateFavoriteBadges();
  renderStudioInlineNotesPanel();
  flashInlineSaveStatus('Label added');
}

function addInlineStudioLabelFromInput() {
  if (!studioInlineLabelInput) return;
  const text = studioInlineLabelInput.value.trim();
  const color = studioInlineLabelColor ? studioInlineLabelColor.value : 'cyan';
  if (!text) return;
  addInlineStudioLabel(text, color);
  studioInlineLabelInput.value = '';
  studioInlineLabelInput.focus();
}

function updateStudioFavActionButtons() {
  if (!currentSongId) return;
  const favItem = getFavoriteItem(currentSongId);
  const isFav = Boolean(favItem);

  [
    [headerFavBtn, headerFavBtnText, isFav ? 'Favorited' : 'Favorite'],
    [studioFavBtn, studioFavBtnText, isFav ? 'Favorited' : 'Add to Favorites']
  ].forEach(([btn, textEl, label]) => {
    if (!btn) return;
    btn.classList.toggle('is-favorited', isFav);
    btn.setAttribute('aria-pressed', String(isFav));
    const starEl = btn.querySelector('.fav-star-icon');
    if (starEl) starEl.innerHTML = kcIcon('star', isFav ? 'is-filled' : '');
    if (textEl) textEl.textContent = label;
  });
}

function renderStudioInlineNotesPanel() {
  updateStudioFavActionButtons();
  if (!currentSongId || !catalogSongs[currentSongId]) return;
  const songMeta = catalogSongs[currentSongId];
  const favItem = getFavoriteItem(currentSongId);
  const isUncredited = getSongChoreographersList(songMeta).length === 0;

  if (studioFolderSelect) {
    studioFolderSelect.innerHTML = '<option value="">📥 Ungrouped</option>';
    favoritesState.folders.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = `${f.emoji} ${f.name}`;
      studioFolderSelect.appendChild(opt);
    });
    studioFolderSelect.value = favItem && favItem.folderId ? favItem.folderId : '';
  }

  if (studioInlineLabelsChips) {
    studioInlineLabelsChips.innerHTML = '';
    const labels = (favItem && favItem.labels) || [];
    if (labels.length === 0) {
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px; color:var(--text-muted);';
      hint.textContent = 'No labels yet';
      studioInlineLabelsChips.appendChild(hint);
    } else {
      labels.forEach((lb) => {
        const pill = document.createElement('span');
        pill.className = `fav-label-pill color-${sanitizeLabelColor(lb.color)}`;
        pill.innerHTML = `${escapeHtml(lb.text)} <button type="button" class="fav-label-x" aria-label="Remove label ${escapeHtml(lb.text)}">✕</button>`;
        pill.querySelector('.fav-label-x')?.addEventListener('click', () => {
          removeLabelFromFavorite(currentSongId, lb.text);
          renderStudioInlineNotesPanel();
        });
        studioInlineLabelsChips.appendChild(pill);
      });
    }
  }

  if (studioInlineLabelSuggestions) {
    studioInlineLabelSuggestions.innerHTML = '';
    const existingSet = new Set(((favItem && favItem.labels) || []).map((lb) => lb.text.toLowerCase()));
    const suggestions = [];
    if (isUncredited) {
      suggestions.push({ text: 'Choreographer credit pending', color: 'purple', highlight: true });
    }
    suggestions.push(
      { text: 'Moving ver.', color: 'amber', highlight: false },
      { text: 'Learning', color: 'cyan', highlight: false },
      { text: 'Mastered', color: 'green', highlight: false },
      { text: 'Hard', color: 'pink', highlight: false },
      { text: 'Stage', color: 'purple', highlight: false }
    );
    suggestions.forEach((s) => {
      if (existingSet.has(s.text.toLowerCase())) return;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `inline-suggest-chip${s.highlight ? ' is-highlight' : ''}`;
      chip.textContent = `+ ${s.text}`;
      chip.addEventListener('click', () => addInlineStudioLabel(s.text, s.color));
      studioInlineLabelSuggestions.appendChild(chip);
    });
  }

  if (studioInlineNoteInput && document.activeElement !== studioInlineNoteInput) {
    studioInlineNoteInput.value = favItem ? favItem.note || '' : '';
  }
  if (studioInlineClearNoteBtn) {
    studioInlineClearNoteBtn.classList.toggle('hidden', !(favItem && favItem.note && favItem.note.trim()));
  }

  if (studioNoteSuggestionsRow) {
    studioNoteSuggestionsRow.innerHTML = '';
    const noteStarters = [];
    if (isUncredited) noteStarters.push({ text: 'Choreographer credit pending', highlight: true });
    noteStarters.push(
      { text: 'Moving ver. — watch camera angles', highlight: false },
      { text: 'Practice chorus at 0.75x', highlight: false },
      { text: 'Check bridge 8-count transition', highlight: false }
    );
    noteStarters.forEach((ns) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `inline-suggest-chip${ns.highlight ? ' is-highlight' : ''}`;
      chip.textContent = `+ "${ns.text}"`;
      chip.addEventListener('click', () => {
        if (!studioInlineNoteInput) return;
        const cur = studioInlineNoteInput.value.trim();
        if (cur.toLowerCase().includes(ns.text.toLowerCase())) return;
        studioInlineNoteInput.value = cur ? `${cur}\n${ns.text}` : ns.text;
        persistInlineStudioNote();
      });
      studioNoteSuggestionsRow.appendChild(chip);
    });
  }
}

// ============================================================
// Favorites Workspace (Reorderable, Custom Notes, Labels & Folder Maps)
// ============================================================
const VALID_LABEL_COLORS = new Set(['pink', 'cyan', 'purple', 'amber', 'green']);

function sanitizeLabelColor(color) {
  return VALID_LABEL_COLORS.has(color) ? color : 'cyan';
}

function loadFavorites() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') {
      favoritesState = { items: [], folders: [], viewMode: 'list' };
      return;
    }

    const folders = Array.isArray(raw.folders)
      ? raw.folders
          .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string' && f.name.trim())
          .map((f) => ({
            id: f.id,
            name: f.name.trim().slice(0, 40),
            emoji: typeof f.emoji === 'string' && f.emoji ? f.emoji : '📁',
            color: typeof f.color === 'string' && f.color ? f.color : '#ff3366'
          }))
      : [];
    const folderIds = new Set(folders.map((f) => f.id));

    const seenSongIds = new Set();
    const items = Array.isArray(raw.items)
      ? raw.items
          .filter((it) => {
            if (!it || typeof it.songId !== 'string') return false;
            if (!catalogSongs[it.songId] || seenSongIds.has(it.songId)) return false;
            seenSongIds.add(it.songId);
            return true;
          })
          .map((it) => ({
            songId: it.songId,
            folderId: it.folderId && folderIds.has(it.folderId) ? it.folderId : null,
            note: typeof it.note === 'string' ? it.note.slice(0, 300) : '',
            labels: Array.isArray(it.labels)
              ? it.labels
                  .filter((lb) => lb && typeof lb.text === 'string' && lb.text.trim())
                  .map((lb) => ({
                    text: lb.text.trim().slice(0, 24),
                    color: sanitizeLabelColor(lb.color)
                  }))
              : [],
            addedAt: Number(it.addedAt) || Date.now()
          }))
      : [];

    favoritesState = {
      items,
      folders,
      viewMode: raw.viewMode === 'map' ? 'map' : 'list'
    };
  } catch (e) {
    favoritesState = { items: [], folders: [], viewMode: 'list' };
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoritesState));
  } catch (e) {
    console.warn('Could not persist favorites:', e);
  }
  renderStudioLeftFavs();
}

function isSongFavorited(songId) {
  return favoritesState.items.some((it) => it.songId === songId);
}

function getFavoriteItem(songId) {
  return favoritesState.items.find((it) => it.songId === songId) || null;
}

function ensureFavoriteItem(songId) {
  let item = getFavoriteItem(songId);
  if (!item) {
    item = {
      songId,
      folderId: null,
      note: '',
      labels: [],
      addedAt: Date.now()
    };
    favoritesState.items.push(item);
  }
  return item;
}

async function toggleFavorite(songId) {
  if (!songId || !catalogSongs[songId]) return false;
  const idx = favoritesState.items.findIndex((it) => it.songId === songId);
  let nowFavorited = false;
  if (idx >= 0) {
    const existing = favoritesState.items[idx];
    const hasCustomData = Boolean(
      (existing.note && existing.note.trim()) ||
        (existing.labels && existing.labels.length > 0) ||
        existing.folderId
    );
    if (hasCustomData) {
      const song = catalogSongs[songId];
      const details = [];
      if (existing.note && existing.note.trim()) details.push('a custom practice note');
      if (existing.labels && existing.labels.length > 0) {
        details.push(`${existing.labels.length} label${existing.labels.length === 1 ? '' : 's'}`);
      }
      if (existing.folderId) {
        const fObj = favoritesState.folders.find((f) => f.id === existing.folderId);
        if (fObj) details.push(`folder "${fObj.name}"`);
      }
      const ok = await openConfirmDialog({
        title: `Remove "${song ? song.title : songId}" from Favorites?`,
        message: `This favorite has ${details.join(', ')}. Removing it will permanently delete your note and labels for this song.`,
        confirmText: 'Remove Favorite'
      });
      if (!ok) return true;
    }
    const freshIdx = favoritesState.items.findIndex((it) => it.songId === songId);
    if (freshIdx >= 0) favoritesState.items.splice(freshIdx, 1);
    nowFavorited = false;
  } else {
    favoritesState.items.push({
      songId,
      folderId: favActiveFolder !== 'all' && favActiveFolder !== 'ungrouped' ? favActiveFolder : null,
      note: '',
      labels: [],
      addedAt: Date.now()
    });
    nowFavorited = true;
  }
  saveFavorites();
  updateFavoriteBadges();
  if (currentSongId === songId) {
    renderStudioInlineNotesPanel();
  }
  if (currentViewMode === 'home' && homeActiveTab === 'favorites') {
    renderFavoritesSection();
  }
  return nowFavorited;
}

function updateFavoriteBadges() {
  const count = favoritesState.items.length;
  if (navFavCount) {
    navFavCount.textContent = String(count);
    navFavCount.classList.toggle('hidden', count === 0);
  }
  if (homeFavTabCount) {
    homeFavTabCount.textContent = String(count);
    homeFavTabCount.classList.toggle('hidden', count === 0);
  }

  // Sync star icons across all visible homepage & picker cards immediately
  document.querySelectorAll('.card-fav-btn[data-song-id], .picker-fav-btn[data-song-id]').forEach((btn) => {
    const sid = btn.dataset.songId;
    const isFav = isSongFavorited(sid);
    btn.classList.toggle('is-favorited', isFav);
    btn.setAttribute('aria-pressed', String(isFav));
    btn.textContent = isFav ? '★' : '☆';
    const label = isFav ? 'Remove from Favorites' : 'Save to Favorites';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  });

  updateStudioFavActionButtons();
  renderStudioLeftFavs();
}

function moveFavoriteStep(songId, delta) {
  const visible = getFilteredFavoriteItems();
  const visIdx = visible.findIndex((it) => it.songId === songId);
  if (visIdx < 0) return;
  const targetVisIdx = visIdx + delta;
  if (targetVisIdx < 0 || targetVisIdx >= visible.length) return;

  const targetSongId = visible[targetVisIdx].songId;
  const fromIdx = favoritesState.items.findIndex((it) => it.songId === songId);
  const toIdx = favoritesState.items.findIndex((it) => it.songId === targetSongId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

  const [moved] = favoritesState.items.splice(fromIdx, 1);
  favoritesState.items.splice(toIdx, 0, moved);
  saveFavorites();
  renderFavoritesSection();
}

function reorderFavoriteItem(sourceSongId, targetSongId, targetFolderId = undefined) {
  if (!sourceSongId) return;
  const fromIdx = favoritesState.items.findIndex((it) => it.songId === sourceSongId);
  if (fromIdx < 0) return;

  const [moved] = favoritesState.items.splice(fromIdx, 1);
  if (targetFolderId !== undefined) {
    moved.folderId = targetFolderId;
  }

  if (targetSongId && targetSongId !== sourceSongId) {
    const toIdx = favoritesState.items.findIndex((it) => it.songId === targetSongId);
    if (toIdx >= 0) {
      favoritesState.items.splice(toIdx, 0, moved);
    } else {
      favoritesState.items.push(moved);
    }
  } else {
    favoritesState.items.push(moved);
  }

  saveFavorites();
  renderFavoritesSection();
}

function setFavoriteFolder(songId, folderId) {
  const item = getFavoriteItem(songId);
  if (!item) return;
  item.folderId = folderId || null;
  saveFavorites();
  renderFavoritesSection();
}

function removeLabelFromFavorite(songId, labelText) {
  const item = getFavoriteItem(songId);
  if (!item) return;
  item.labels = (item.labels || []).filter((lb) => lb.text.toLowerCase() !== labelText.toLowerCase());
  saveFavorites();
  updateStudioFavActionButtons();
  renderFavoritesSection();
}

async function deleteFavoriteFolder(folderId) {
  const folder = favoritesState.folders.find((f) => f.id === folderId);
  if (!folder) return;
  const songCount = favoritesState.items.filter((it) => it.folderId === folderId).length;
  const ok = await openConfirmDialog({
    title: `Delete folder "${folder.emoji} ${folder.name}"?`,
    message:
      songCount > 0
        ? `Are you sure you want to delete this folder? Its ${songCount} saved ${songCount === 1 ? 'choreography' : 'choreographies'} will remain in Favorites under Ungrouped.`
        : 'Are you sure you want to permanently delete this empty folder?',
    confirmText: 'Delete Folder'
  });
  if (!ok) return;

  favoritesState.folders = favoritesState.folders.filter((f) => f.id !== folderId);
  favoritesState.items.forEach((it) => {
    if (it.folderId === folderId) it.folderId = null;
  });
  if (favActiveFolder === folderId) favActiveFolder = 'all';
  saveFavorites();
  renderStudioInlineNotesPanel();
  renderFavoritesSection();
}

function getFilteredFavoriteItems() {
  let items = favoritesState.items.filter((it) => Boolean(catalogSongs[it.songId]));

  if (favoritesState.viewMode === 'list') {
    if (favActiveFolder === 'ungrouped') {
      items = items.filter((it) => !it.folderId);
    } else if (favActiveFolder !== 'all') {
      items = items.filter((it) => it.folderId === favActiveFolder);
    }
  }

  if (favActiveLabel) {
    const targetLower = favActiveLabel.toLowerCase();
    items = items.filter((it) => (it.labels || []).some((lb) => lb.text.toLowerCase() === targetLower));
  }

  if (favSearchQuery) {
    const qTokens = normalizeSearchText(favSearchQuery).split(' ').filter(Boolean);
    items = items.filter((it) => {
      const song = catalogSongs[it.songId];
      if (!song) return false;
      if (matchesLiberalSearch(song, favSearchQuery)) return true;
      const folderObj = favoritesState.folders.find((f) => f.id === it.folderId);
      const extraCorpus = normalizeSearchText(
        [
          song.artist,
          song.title,
          it.note || '',
          ...(it.labels || []).map((lb) => lb.text),
          folderObj ? folderObj.name : ''
        ].join(' ')
      );
      return qTokens.every((t) => extraCorpus.includes(t));
    });
  }

  return items;
}

function initFavorites() {
  loadFavorites();
  updateFavoriteBadges();

  if (favViewListBtn) {
    favViewListBtn.addEventListener('click', () => {
      favoritesState.viewMode = 'list';
      saveFavorites();
      renderFavoritesSection();
    });
  }

  if (favViewMapBtn) {
    favViewMapBtn.addEventListener('click', () => {
      favoritesState.viewMode = 'map';
      saveFavorites();
      renderFavoritesSection();
    });
  }

  if (favNewFolderBtn) {
    favNewFolderBtn.addEventListener('click', () => {
      openFavFolderDialog(null);
    });
  }

  if (favSearchInput) {
    favSearchInput.addEventListener('input', (e) => {
      favSearchQuery = (e.target.value || '').trim();
      renderFavoritesSection();
    });
  }

  // Folder Dialog Controls
  if (favFolderEmojiRow) {
    favFolderEmojiRow.querySelectorAll('.emoji-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingFolderEmoji = btn.dataset.emoji || '📁';
        favFolderEmojiRow.querySelectorAll('.emoji-pick').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });
  }

  if (favFolderColorRow) {
    favFolderColorRow.querySelectorAll('.color-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingFolderColor = btn.dataset.color || '#ff3366';
        favFolderColorRow.querySelectorAll('.color-pick').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });
  }

  if (favFolderCancelBtn && favFolderDialog) {
    favFolderCancelBtn.addEventListener('click', () => favFolderDialog.close());
  }

  if (favFolderForm) {
    favFolderForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (favFolderNameInput ? favFolderNameInput.value : '').trim().slice(0, 40);
      if (!name) return;

      if (editingFolderId) {
        const existing = favoritesState.folders.find((f) => f.id === editingFolderId);
        if (existing) {
          existing.name = name;
          existing.emoji = editingFolderEmoji;
          existing.color = editingFolderColor;
        }
      } else {
        const newId = `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        favoritesState.folders.push({
          id: newId,
          name,
          emoji: editingFolderEmoji,
          color: editingFolderColor
        });
      }

      saveFavorites();
      if (favFolderDialog) favFolderDialog.close();
      renderStudioInlineNotesPanel();
      renderFavoritesSection();
    });
  }

  // Note & Labels Dialog Controls
  if (favNoteAddLabelBtn) {
    favNoteAddLabelBtn.addEventListener('click', () => {
      addEditingNoteLabelFromInput();
    });
  }

  if (favNoteLabelInput) {
    favNoteLabelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addEditingNoteLabelFromInput();
      }
    });
  }

  if (favNoteDialog) {
    favNoteDialog.querySelectorAll('.label-preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = (btn.dataset.label || '').trim();
        const color = sanitizeLabelColor(btn.dataset.color || 'cyan');
        addEditingNoteLabel(text, color);
      });
    });
  }

  if (favNoteClearBtn) {
    favNoteClearBtn.addEventListener('click', () => {
      if (favNoteTextarea) favNoteTextarea.value = '';
      editingNoteLabels = [];
      renderEditingNoteLabels();
    });
  }

  if (favNoteCancelBtn && favNoteDialog) {
    favNoteCancelBtn.addEventListener('click', () => favNoteDialog.close());
  }

  if (favNoteForm) {
    favNoteForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editingNoteSongId || !catalogSongs[editingNoteSongId]) return;

      // Capture any un-added text sitting in the label input before saving
      if (favNoteLabelInput && favNoteLabelInput.value.trim()) {
        addEditingNoteLabelFromInput();
      }

      const item = ensureFavoriteItem(editingNoteSongId);
      const selectedFolder = favNoteFolderSelect ? favNoteFolderSelect.value : '';
      item.folderId = selectedFolder || null;
      item.note = (favNoteTextarea ? favNoteTextarea.value : '').trim().slice(0, 300);
      item.labels = editingNoteLabels.map((lb) => ({
        text: lb.text,
        color: sanitizeLabelColor(lb.color)
      }));

      saveFavorites();
      updateFavoriteBadges();
      if (favNoteDialog) favNoteDialog.close();
      if (currentViewMode === 'home' && homeActiveTab === 'favorites') {
        renderFavoritesSection();
      }
    });
  }
}

function openFavFolderDialog(folderId = null) {
  if (!favFolderDialog) return;
  editingFolderId = folderId;
  const existing = folderId ? favoritesState.folders.find((f) => f.id === folderId) : null;

  if (favFolderDialogTitle) {
    favFolderDialogTitle.textContent = existing ? 'Rename Folder' : 'New Folder';
  }
  if (favFolderNameInput) {
    favFolderNameInput.value = existing ? existing.name : '';
  }
  editingFolderEmoji = existing ? existing.emoji : '📁';
  editingFolderColor = existing ? existing.color : '#ff3366';

  if (favFolderEmojiRow) {
    favFolderEmojiRow.querySelectorAll('.emoji-pick').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.emoji === editingFolderEmoji);
    });
  }
  if (favFolderColorRow) {
    favFolderColorRow.querySelectorAll('.color-pick').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color === editingFolderColor);
    });
  }

  favFolderDialog.showModal();
  if (favFolderNameInput) {
    requestAnimationFrame(() => {
      favFolderNameInput.focus();
      favFolderNameInput.select();
    });
  }
}

function addEditingNoteLabel(text, color) {
  const clean = String(text || '').trim().slice(0, 24);
  if (!clean) return;
  if (editingNoteLabels.some((lb) => lb.text.toLowerCase() === clean.toLowerCase())) return;
  if (editingNoteLabels.length >= 8) return;
  editingNoteLabels.push({ text: clean, color: sanitizeLabelColor(color) });
  renderEditingNoteLabels();
}

function addEditingNoteLabelFromInput() {
  if (!favNoteLabelInput) return;
  const text = favNoteLabelInput.value.trim();
  const color = favNoteLabelColor ? favNoteLabelColor.value : 'cyan';
  if (!text) return;
  addEditingNoteLabel(text, color);
  favNoteLabelInput.value = '';
  favNoteLabelInput.focus();
}

function renderEditingNoteLabels() {
  if (!favNoteLabelsChips) return;
  favNoteLabelsChips.innerHTML = '';
  if (editingNoteLabels.length === 0) {
    const hint = document.createElement('span');
    hint.style.cssText = 'font-size:11.5px; color:var(--text-muted); font-weight:500;';
    hint.textContent = 'No labels yet — add one below or pick a preset.';
    favNoteLabelsChips.appendChild(hint);
    return;
  }

  editingNoteLabels.forEach((lb, idx) => {
    const pill = document.createElement('span');
    pill.className = `fav-label-pill color-${sanitizeLabelColor(lb.color)}`;
    pill.innerHTML = `${escapeHtml(lb.text)} <button type="button" class="fav-label-x" aria-label="Remove label ${escapeHtml(lb.text)}">✕</button>`;
    const xBtn = pill.querySelector('.fav-label-x');
    if (xBtn) {
      xBtn.addEventListener('click', () => {
        editingNoteLabels.splice(idx, 1);
        renderEditingNoteLabels();
      });
    }
    favNoteLabelsChips.appendChild(pill);
  });
}

function openFavNoteDialog(songId) {
  if (!favNoteDialog || !songId || !catalogSongs[songId]) return;
  editingNoteSongId = songId;
  const song = catalogSongs[songId];
  const existing = getFavoriteItem(songId);

  if (favNoteSongSubtitle) {
    favNoteSongSubtitle.textContent = `${song.artist} — ${song.title}${existing ? '' : ' (will be added to Favorites)'}`;
  }

  if (favNoteFolderSelect) {
    favNoteFolderSelect.innerHTML = '<option value="">📥 Ungrouped</option>';
    favoritesState.folders.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = `${f.emoji} ${f.name}`;
      favNoteFolderSelect.appendChild(opt);
    });
    favNoteFolderSelect.value = existing && existing.folderId ? existing.folderId : '';
  }

  editingNoteLabels = existing && Array.isArray(existing.labels)
    ? existing.labels.map((lb) => ({ text: lb.text, color: sanitizeLabelColor(lb.color) }))
    : [];
  renderEditingNoteLabels();

  if (favNotePendingChoreoPreset) {
    const isUncredited = getSongChoreographersList(song).length === 0;
    favNotePendingChoreoPreset.classList.toggle('hidden', !isUncredited);
  }

  if (favNoteLabelInput) favNoteLabelInput.value = '';
  if (favNoteTextarea) favNoteTextarea.value = existing ? existing.note || '' : '';

  favNoteDialog.showModal();
  if (favNoteTextarea) {
    requestAnimationFrame(() => favNoteTextarea.focus());
  }
}

function renderFavoritesSection() {
  if (!homeFavoritesSection || !favCardsContainer) return;

  const totalCount = favoritesState.items.length;
  const folderCount = favoritesState.folders.length;
  if (favSummarySub) {
    if (totalCount === 0) {
      favSummarySub.textContent =
        'Star choreographies from Discover, the Picker, or Studio to build your personal practice list, organize into folders, reorder freely, and add labels or notes.';
    } else {
      const fPart = folderCount > 0 ? ` across ${folderCount} ${folderCount === 1 ? 'folder' : 'folders'}` : '';
      favSummarySub.textContent = `${totalCount} saved ${totalCount === 1 ? 'choreography' : 'choreographies'}${fPart} · Drag cards to reorder or move between folders.`;
    }
  }

  // Update View Toggle Buttons
  const isMap = favoritesState.viewMode === 'map';
  if (favViewListBtn) {
    favViewListBtn.classList.toggle('active', !isMap);
    favViewListBtn.setAttribute('aria-pressed', String(!isMap));
  }
  if (favViewMapBtn) {
    favViewMapBtn.classList.toggle('active', isMap);
    favViewMapBtn.setAttribute('aria-pressed', String(isMap));
  }

  renderFavoritesFoldersBar();
  renderFavoritesLabelFilterBar();

  const filteredItems = getFilteredFavoriteItems();
  favCardsContainer.innerHTML = '';

  if (totalCount === 0 && !isMap) {
    const empty = document.createElement('div');
    empty.className = 'fav-empty-state';
    empty.innerHTML = `
      <div style="font-size:32px;">⭐</div>
      <h3>No Favorites Saved Yet</h3>
      <p style="max-width:440px; font-size:13px;">Click the <strong>☆</strong> star on any choreography card, inside the search picker, or in the Studio header to start building your custom dance practice lists and folder maps.</p>
      <button type="button" class="home-see-all-btn" id="favExploreDiscoverBtn">✨ Explore Choreographies</button>
    `;
    const btn = empty.querySelector('#favExploreDiscoverBtn');
    if (btn) {
      btn.addEventListener('click', () => showHomeView(true, 'discover'));
    }
    favCardsContainer.appendChild(empty);
    return;
  }

  if (isMap) {
    renderFavoritesMapView(filteredItems);
  } else {
    renderFavoritesListView(filteredItems);
  }
}

function attachFolderDropTarget(el, targetFolderId) {
  el.addEventListener('dragover', (e) => {
    if (!draggedFavSongId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    el.classList.add('is-drop-target');
  });
  el.addEventListener('dragleave', () => {
    el.classList.remove('is-drop-target');
  });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('is-drop-target');
    const sourceId = draggedFavSongId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
    if (sourceId) {
      setFavoriteFolder(sourceId, targetFolderId);
      draggedFavSongId = null;
    }
  });
}

function renderFavoritesFoldersBar() {
  if (!favFoldersBar) return;
  favFoldersBar.innerHTML = '';

  const counts = { all: favoritesState.items.length, ungrouped: 0 };
  favoritesState.folders.forEach((f) => {
    counts[f.id] = 0;
  });
  favoritesState.items.forEach((it) => {
    if (it.folderId && Object.prototype.hasOwnProperty.call(counts, it.folderId)) {
      counts[it.folderId] += 1;
    } else {
      counts.ungrouped += 1;
    }
  });

  // All pill
  const allPill = document.createElement('button');
  allPill.type = 'button';
  allPill.className = `fav-folder-pill${favActiveFolder === 'all' ? ' active' : ''}`;
  allPill.innerHTML = `${kcIcon('star', 'kc-icon-sm')} All <span class="fav-folder-count">${counts.all}</span>`;
  allPill.addEventListener('click', () => {
    favActiveFolder = 'all';
    renderFavoritesSection();
  });
  favFoldersBar.appendChild(allPill);

  // Ungrouped pill (also drop target to remove from folder)
  const ungroupedPill = document.createElement('button');
  ungroupedPill.type = 'button';
  ungroupedPill.className = `fav-folder-pill${favActiveFolder === 'ungrouped' ? ' active' : ''}`;
  ungroupedPill.innerHTML = `${kcIcon('inbox', 'kc-icon-sm')} Ungrouped <span class="fav-folder-count">${counts.ungrouped}</span>`;
  ungroupedPill.addEventListener('click', () => {
    favActiveFolder = 'ungrouped';
    renderFavoritesSection();
  });
  attachFolderDropTarget(ungroupedPill, null);
  favFoldersBar.appendChild(ungroupedPill);

  // Custom Folder pills
  favoritesState.folders.forEach((folder) => {
    const pill = document.createElement('div');
    pill.className = `fav-folder-pill${favActiveFolder === folder.id ? ' active' : ''}`;
    pill.style.setProperty('--folder-accent', folder.color || '#ff3366');
    pill.setAttribute('role', 'tab');
    pill.setAttribute('aria-selected', String(favActiveFolder === folder.id));
    pill.tabIndex = 0;

    pill.innerHTML = `
      <span>${escapeHtml(folder.emoji)} ${escapeHtml(folder.name)}</span>
      <span class="fav-folder-count">${counts[folder.id] || 0}</span>
      <button type="button" class="fav-folder-manage-btn" data-action="edit" title="Rename or edit folder" aria-label="Edit folder ${escapeHtml(folder.name)}">✎</button>
      <button type="button" class="fav-folder-manage-btn" data-action="delete" title="Delete folder (songs stay in Favorites)" aria-label="Delete folder ${escapeHtml(folder.name)}">✕</button>
    `;

    pill.addEventListener('click', (e) => {
      if (e.target.closest('.fav-folder-manage-btn')) return;
      favActiveFolder = folder.id;
      renderFavoritesSection();
    });
    pill.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        favActiveFolder = folder.id;
        renderFavoritesSection();
      }
    });

    const editBtn = pill.querySelector('[data-action="edit"]');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFavFolderDialog(folder.id);
      });
    }
    const delBtn = pill.querySelector('[data-action="delete"]');
    if (delBtn) {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteFavoriteFolder(folder.id);
      });
    }

    attachFolderDropTarget(pill, folder.id);
    favFoldersBar.appendChild(pill);
  });
}

function renderFavoritesLabelFilterBar() {
  if (!favLabelFilterBar) return;
  const labelMap = new Map();
  favoritesState.items.forEach((it) => {
    (it.labels || []).forEach((lb) => {
      const key = lb.text.toLowerCase();
      if (!labelMap.has(key)) {
        labelMap.set(key, { text: lb.text, color: sanitizeLabelColor(lb.color), count: 1 });
      } else {
        labelMap.get(key).count += 1;
      }
    });
  });

  if (labelMap.size === 0) {
    favLabelFilterBar.classList.add('hidden');
    favLabelFilterBar.innerHTML = '';
    if (favActiveLabel) favActiveLabel = null;
    return;
  }

  favLabelFilterBar.classList.remove('hidden');
  favLabelFilterBar.innerHTML = `<span class="fav-label-filter-title">${kcIcon('tag', 'kc-icon-sm')} Filter by label:</span>`;

  labelMap.forEach((info) => {
    const isActive = favActiveLabel && favActiveLabel.toLowerCase() === info.text.toLowerCase();
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `fav-label-pill color-${info.color} is-clickable${isActive ? ' is-active' : ''}`;
    chip.textContent = `${info.text} (${info.count})`;
    chip.addEventListener('click', () => {
      favActiveLabel = isActive ? null : info.text;
      renderFavoritesSection();
    });
    favLabelFilterBar.appendChild(chip);
  });

  if (favActiveLabel) {
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'fav-mini-btn';
    clearBtn.textContent = 'Clear label ✕';
    clearBtn.addEventListener('click', () => {
      favActiveLabel = null;
      renderFavoritesSection();
    });
    favLabelFilterBar.appendChild(clearBtn);
  }
}

function renderFavoritesListView(filteredItems) {
  if (filteredItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'fav-empty-state';
    empty.innerHTML = `
      <div style="font-size:26px;">🔍</div>
      <h3>No Favorites Match Your Filter</h3>
      <p style="font-size:13px;">Try clearing your label filter, folder selection, or search query.</p>
      <button type="button" class="home-see-all-btn" id="favResetFiltersBtn">Reset Filters</button>
    `;
    const btn = empty.querySelector('#favResetFiltersBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        favActiveFolder = 'all';
        favActiveLabel = null;
        favSearchQuery = '';
        if (favSearchInput) favSearchInput.value = '';
        renderFavoritesSection();
      });
    }
    favCardsContainer.appendChild(empty);
    return;
  }

  const stack = document.createElement('div');
  stack.className = 'fav-list-stack';

  filteredItems.forEach((item, idx) => {
    const song = catalogSongs[item.songId];
    if (!song) return;

    const card = document.createElement('article');
    card.className = 'fav-item-card';
    card.draggable = true;
    card.dataset.songId = song.id;

    const thumbChain = getYoutubeThumbChain(song, 'picker');
    const thumbUrl = thumbChain[0] || '';
    const choreoList = (song.choreographers || []).filter((n) => n && n !== 'Unknown');
    const metaSub = [
      song.artist,
      song.bpm ? `${Math.round(song.bpm)} BPM` : '',
      choreoList.length > 0 ? `🕺 ${choreoList.slice(0, 2).join(', ')}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    const folderOptionsHtml = [
      `<option value=""${!item.folderId ? ' selected' : ''}>📥 Ungrouped</option>`,
      ...favoritesState.folders.map(
        (f) =>
          `<option value="${escapeHtml(f.id)}"${item.folderId === f.id ? ' selected' : ''}>${escapeHtml(f.emoji)} ${escapeHtml(f.name)}</option>`
      )
    ].join('');

    const labelsHtml =
      item.labels && item.labels.length > 0
        ? `<div class="fav-labels-row">${item.labels
            .map(
              (lb) =>
                `<span class="fav-label-pill color-${sanitizeLabelColor(lb.color)}">${escapeHtml(lb.text)}<button type="button" class="fav-label-x" data-remove-label="${escapeHtml(lb.text)}" title="Remove label" aria-label="Remove label ${escapeHtml(lb.text)}">✕</button></span>`
            )
            .join('')}</div>`
        : '';

    const noteHtml =
      item.note && item.note.trim() ? `<div class="fav-note-box">${escapeHtml(item.note.trim())}</div>` : '';

    card.innerHTML = `
      <div class="fav-drag-col">
        <button type="button" class="fav-order-btn" data-move="up" title="Move up" aria-label="Move ${escapeHtml(song.title)} up"${idx === 0 ? ' disabled' : ''}>▲</button>
        <span class="fav-drag-handle" title="Drag to reorder or drop onto a folder" aria-hidden="true">⋮⋮</span>
        <button type="button" class="fav-order-btn" data-move="down" title="Move down" aria-label="Move ${escapeHtml(song.title)} down"${idx === filteredItems.length - 1 ? ' disabled' : ''}>▼</button>
      </div>
      <button type="button" class="fav-thumb-btn" title="Open in Studio">
        ${thumbUrl ? `<img src="${thumbUrl}" alt="${escapeHtml(song.artist)} - ${escapeHtml(song.title)}" loading="lazy" />` : ''}
        <span class="fav-thumb-play" aria-hidden="true">▶</span>
      </button>
      <div class="fav-item-body">
        <div class="fav-item-top">
          <button type="button" class="fav-song-open-btn" title="Practice in Studio">
            <span class="fav-song-title">${escapeHtml(song.title)}</span>
            <span class="fav-song-artist">${escapeHtml(metaSub)}</span>
          </button>
          <div class="fav-item-controls">
            <select class="fav-folder-select" aria-label="Assign folder for ${escapeHtml(song.title)}">${folderOptionsHtml}</select>
            <button type="button" class="fav-mini-btn" data-action="note" title="Add or edit custom labels and practice note">📝 ${item.note || (item.labels && item.labels.length) ? 'Edit Note / Labels' : 'Add Note / Labels'}</button>
            <button type="button" class="fav-mini-btn is-danger" data-action="remove" title="Remove from Favorites" aria-label="Remove ${escapeHtml(song.title)} from Favorites">✕</button>
          </div>
        </div>
        ${labelsHtml}
        ${noteHtml}
      </div>
    `;

    applyThumbFallbackHandlers(card.querySelector('.fav-thumb-btn img'), thumbChain);

    card.querySelector('.fav-thumb-btn')?.addEventListener('click', () => openSongInStudio(song.id));
    card.querySelector('.fav-song-open-btn')?.addEventListener('click', () => openSongInStudio(song.id));
    card.querySelector('[data-move="up"]')?.addEventListener('click', () => moveFavoriteStep(song.id, -1));
    card.querySelector('[data-move="down"]')?.addEventListener('click', () => moveFavoriteStep(song.id, 1));
    card.querySelector('.fav-folder-select')?.addEventListener('change', (e) => {
      setFavoriteFolder(song.id, e.target.value || null);
    });
    card.querySelector('[data-action="note"]')?.addEventListener('click', () => openFavNoteDialog(song.id));
    card.querySelector('[data-action="remove"]')?.addEventListener('click', () => toggleFavorite(song.id));

    card.querySelectorAll('[data-remove-label]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeLabelFromFavorite(song.id, btn.dataset.removeLabel || '');
      });
    });

    // Drag & Drop reordering
    card.addEventListener('dragstart', (e) => {
      draggedFavSongId = song.id;
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', song.id);
      }
    });
    card.addEventListener('dragend', () => {
      draggedFavSongId = null;
      card.classList.remove('is-dragging');
      stack.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
    });
    card.addEventListener('dragover', (e) => {
      if (!draggedFavSongId || draggedFavSongId === song.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      card.classList.add('is-drag-over');
    });
    card.addEventListener('dragleave', () => {
      card.classList.remove('is-drag-over');
    });
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('is-drag-over');
      const sourceId = draggedFavSongId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      if (sourceId && sourceId !== song.id) {
        reorderFavoriteItem(sourceId, song.id);
        draggedFavSongId = null;
      }
    });

    stack.appendChild(card);
  });

  favCardsContainer.appendChild(stack);
}

function renderFavoritesMapView(filteredItems) {
  const board = document.createElement('div');
  board.className = 'fav-map-board';

  const columns = [
    ...favoritesState.folders.map((f) => ({
      id: f.id,
      name: f.name,
      emoji: f.emoji,
      color: f.color,
      isCustom: true
    })),
    {
      id: null,
      name: 'Ungrouped',
      emoji: '📥',
      color: '#64748b',
      isCustom: false
    }
  ];

  columns.forEach((col) => {
    const colItems = filteredItems.filter((it) => (col.id === null ? !it.folderId : it.folderId === col.id));
    const colEl = document.createElement('section');
    colEl.className = 'fav-map-column';
    colEl.style.setProperty('--col-accent', col.color || '#00d2ff');

    const headerEl = document.createElement('div');
    headerEl.className = 'fav-map-col-header';
    headerEl.innerHTML = `
      <div class="fav-map-col-title">
        <span>${escapeHtml(col.emoji)}</span>
        <span>${escapeHtml(col.name)}</span>
        <span class="fav-folder-count">${colItems.length}</span>
      </div>
      ${
        col.isCustom
          ? `<div style="display:flex; gap:4px;">
              <button type="button" class="fav-folder-manage-btn" data-action="edit" title="Edit folder">✎</button>
              <button type="button" class="fav-folder-manage-btn" data-action="delete" title="Delete folder">✕</button>
            </div>`
          : ''
      }
    `;

    headerEl.querySelector('[data-action="edit"]')?.addEventListener('click', () => openFavFolderDialog(col.id));
    headerEl.querySelector('[data-action="delete"]')?.addEventListener('click', () => deleteFavoriteFolder(col.id));

    const cardsWrap = document.createElement('div');
    cardsWrap.className = 'fav-map-cards';

    if (colItems.length === 0) {
      const hint = document.createElement('div');
      hint.style.cssText = 'font-size:12px; color:var(--text-muted); padding:14px 8px; text-align:center; border:1px dashed var(--border-subtle); border-radius:8px;';
      hint.textContent = 'Drop choreographies here';
      cardsWrap.appendChild(hint);
    } else {
      colItems.forEach((item) => {
        const song = catalogSongs[item.songId];
        if (!song) return;
        const thumbChain = getYoutubeThumbChain(song, 'picker');
        const thumbUrl = thumbChain[0] || '';

        const card = document.createElement('div');
        card.className = 'fav-map-card';
        card.draggable = true;
        card.dataset.songId = song.id;

        const labelsHtml =
          item.labels && item.labels.length > 0
            ? `<div class="fav-labels-row">${item.labels
                .map((lb) => `<span class="fav-label-pill color-${sanitizeLabelColor(lb.color)}">${escapeHtml(lb.text)}</span>`)
                .join('')}</div>`
            : '';

        const noteHtml =
          item.note && item.note.trim() ? `<div class="fav-note-box">${escapeHtml(item.note.trim())}</div>` : '';

        card.innerHTML = `
          <div class="fav-map-card-head">
            ${thumbUrl ? `<img class="fav-map-mini-thumb" src="${thumbUrl}" alt="" loading="lazy" />` : ''}
            <button type="button" class="fav-song-open-btn" style="flex:1; min-width:0;" title="Practice in Studio">
              <span class="fav-song-title" style="font-size:13px;">${escapeHtml(song.title)}</span>
              <span class="fav-song-artist" style="font-size:11.5px;">${escapeHtml(song.artist)}</span>
            </button>
            <button type="button" class="fav-mini-btn" data-action="note" title="Edit note &amp; labels">📝</button>
            <button type="button" class="fav-mini-btn is-danger" data-action="remove" title="Remove">✕</button>
          </div>
          ${labelsHtml}
          ${noteHtml}
        `;

        applyThumbFallbackHandlers(card.querySelector('.fav-map-mini-thumb'), thumbChain);
        card.querySelector('.fav-song-open-btn')?.addEventListener('click', () => openSongInStudio(song.id));
        card.querySelector('[data-action="note"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openFavNoteDialog(song.id);
        });
        card.querySelector('[data-action="remove"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleFavorite(song.id);
        });

        card.addEventListener('dragstart', (e) => {
          draggedFavSongId = song.id;
          card.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', song.id);
          }
        });
        card.addEventListener('dragend', () => {
          draggedFavSongId = null;
          card.classList.remove('is-dragging');
          board.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
        });
        card.addEventListener('dragover', (e) => {
          if (!draggedFavSongId || draggedFavSongId === song.id) return;
          e.preventDefault();
          e.stopPropagation();
        });
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const sourceId = draggedFavSongId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
          if (sourceId && sourceId !== song.id) {
            reorderFavoriteItem(sourceId, song.id, col.id);
            draggedFavSongId = null;
          }
        });

        cardsWrap.appendChild(card);
      });
    }

    colEl.appendChild(headerEl);
    colEl.appendChild(cardsWrap);
    attachFolderDropTarget(colEl, col.id);
    board.appendChild(colEl);
  });

  // Quick "+ Create Folder" card in Map view
  const addCol = document.createElement('button');
  addCol.type = 'button';
  addCol.className = 'fav-map-column';
  addCol.style.cssText =
    'justify-content:center; align-items:center; border-style:dashed; border-top-style:dashed; --col-accent:var(--border-medium); cursor:pointer; color:var(--text-secondary); background:rgba(18,22,31,0.45);';
  addCol.innerHTML = `<span style="font-size:22px;">➕</span><span style="font-weight:700; font-size:13px;">Create New Folder</span>`;
  addCol.addEventListener('click', () => openFavFolderDialog(null));
  board.appendChild(addCol);

  favCardsContainer.appendChild(board);
}

// ============================================================
// Info & Credits Modal (Wikimedia Commons License Attributions)
// ============================================================
function initCreditsDialog() {
  initDialogLightDismissFallback();

  if (creditsInfoBtn && creditsDialog) {
    creditsInfoBtn.addEventListener('click', () => {
      if (creditsWikiFilter) creditsWikiFilter.value = '';
      renderCreditsWikiList('');
      creditsDialog.showModal();
    });
  }

  if (creditsWikiFilter) {
    creditsWikiFilter.addEventListener('input', (e) => {
      renderCreditsWikiList((e.target.value || '').trim());
    });
  }
}

function initShortcutsDialog() {
  if (shortcutsInfoBtn && shortcutsDialog) {
    shortcutsInfoBtn.addEventListener('click', () => {
      if (shortcutsDialog.open) {
        shortcutsDialog.close();
      } else {
        shortcutsDialog.showModal();
      }
    });
  }
}

function getAllWikimediaArtistAttributions() {
  const sourceArtists = (catalog && Array.isArray(catalog.artists) ? catalog.artists : catalogArtists) || [];
  const combined = [];
  const seenKey = new Set();

  sourceArtists.forEach((a) => {
    if (!a || !(a.image_attribution || a.image)) return;
    const key = `artist:${a.id || a.name}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    combined.push({
      name: a.name,
      korean: a.korean_name || a.korean || '',
      image: a.image,
      image_attribution: a.image_attribution
    });
  });

  catalogChoreographers.forEach((ch) => {
    if (!ch || !(ch.image_attribution || ch.image)) return;
    const key = `choreo:${ch.id || ch.name}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    combined.push({
      name: `${ch.name} (Choreographer)`,
      korean: ch.korean_name || '',
      image: ch.image,
      image_attribution: ch.image_attribution
    });
  });

  return combined.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

function renderCreditsWikiList(filterQuery = '') {
  if (!creditsWikiList) return;
  const allAttributed = getAllWikimediaArtistAttributions();
  const tokens = normalizeSearchText(filterQuery).split(' ').filter(Boolean);

  const filtered = tokens.length
    ? allAttributed.filter((a) => {
        const attr = a.image_attribution || {};
        const corpus = normalizeSearchText(
          [
            a.name,
            a.korean,
            attr.file_name,
            attr.artist,
            attr.license,
            attr.usage_terms,
            attr.credit
          ].join(' ')
        );
        return tokens.every((t) => corpus.includes(t));
      })
    : allAttributed;

  if (creditsWikiCount) {
    if (tokens.length) {
      creditsWikiCount.textContent = `Showing ${filtered.length} of ${allAttributed.length} Wikimedia Commons artist thumbnail attributions`;
    } else {
      creditsWikiCount.textContent = `${allAttributed.length} Wikimedia Commons artist thumbnails credited under Creative Commons / Public Domain licenses`;
    }
  }

  creditsWikiList.innerHTML = '';
  if (filtered.length === 0) {
    creditsWikiList.innerHTML = `<div style="grid-column:1 / -1; text-align:center; padding:24px; color:var(--text-muted); font-size:12.5px;">No matching attributions for "${escapeHtml(filterQuery)}".</div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((a) => {
    const attr = a.image_attribution || {};
    const fileLabel = (attr.file_name || 'Wikimedia Commons file').replace(/^File:/i, '');
    const licenseLabel = attr.license || attr.usage_terms || 'Wikimedia Commons';
    const licenseUrl = attr.license_url || 'https://commons.wikimedia.org/';
    const filePageUrl = attr.file_page || a.image || 'https://commons.wikimedia.org/';
    const authorText = attr.artist || attr.credit || 'Wikimedia Commons contributor';
    const creditExtra =
      attr.credit && attr.artist && attr.credit.trim().toLowerCase() !== attr.artist.trim().toLowerCase()
        ? ` · ${attr.credit}`
        : '';

    const smallImg = shrinkWikimediaThumb(a.image, 120);
    const item = document.createElement('div');
    item.className = 'credits-wiki-item';
    item.innerHTML = `
      ${smallImg ? `<img class="credits-wiki-thumb" src="${escapeHtml(smallImg)}" alt="${escapeHtml(a.name)}" loading="lazy" onerror="this.style.display='none';" />` : ''}
      <div class="credits-wiki-meta">
        <div class="credits-wiki-artist-row">
          <span class="credits-wiki-artist">${escapeHtml(a.name)}</span>
          <a href="${escapeHtml(licenseUrl)}" target="_blank" rel="noopener noreferrer" class="credits-wiki-license" title="View full license deed">${escapeHtml(licenseLabel)}</a>
        </div>
        <a href="${escapeHtml(filePageUrl)}" target="_blank" rel="noopener noreferrer" class="credits-wiki-file" title="${escapeHtml(fileLabel)}">${escapeHtml(fileLabel)} ↗</a>
        <div class="credits-wiki-author">By ${escapeHtml(authorText)}${escapeHtml(creditExtra)}</div>
      </div>
    `;
    frag.appendChild(item);
  });

  creditsWikiList.appendChild(frag);
}

// Safari / legacy browser fallback for HTML <dialog closedby="any"> light dismiss
function initDialogLightDismissFallback() {
  if (typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) {
    return;
  }

  const isClickOutsideDialog = (e, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return e.clientY < rect.top || e.clientY > rect.bottom || e.clientX < rect.left || e.clientX > rect.right;
  };

  document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
    let pointerDownOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pointerDownOutside = e.target === dialog && isClickOutsideDialog(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pointerDownOutside && e.target === dialog && isClickOutsideDialog(e, dialog)) {
        dialog.close();
      }
      pointerDownOutside = false;
    });
  });
}

// ============================================================
// Smart Progressive-Disclosure Track Fix Wizard & Local Overrides
// ============================================================
function deepCloneJson(obj) {
  return obj ? JSON.parse(JSON.stringify(obj)) : obj;
}

function loadSavedTrackFixes() {
  try {
    const raw = JSON.parse(localStorage.getItem(TRACK_FIXES_STORAGE_KEY) || '{}');
    savedTrackFixes = raw && typeof raw === 'object' ? raw : {};
  } catch (e) {
    savedTrackFixes = {};
  }
}

function saveSavedTrackFixes() {
  try {
    localStorage.setItem(TRACK_FIXES_STORAGE_KEY, JSON.stringify(savedTrackFixes));
  } catch (e) {
    console.warn('Could not save local track fixes:', e);
  }
}

function getSongTrackFixes(songId) {
  if (!songId || !Array.isArray(savedTrackFixes[songId])) return [];
  return savedTrackFixes[songId];
}

function getBarMsFromSong(pkg) {
  const bpm = (pkg && pkg.metadata && pkg.metadata.bpm) || 120;
  const beatMs = 60000 / bpm;
  return beatMs * 4;
}

function recalculateBeatsFromMarkers(pkg) {
  const beats = pkg.beats || pkg.minor_markers || [];
  const markers = pkg.major_markers || [];
  if (beats.length === 0 || markers.length === 0) return;

  // Map every beat to its enclosing section and restart 8-counts cleanly on each section's start
  let secIdx = 0;
  let secStartBeatIdx = 0;
  for (let i = 0; i < beats.length; i++) {
    const dMs = beats[i].dance_ms;
    while (secIdx + 1 < markers.length && dMs >= markers[secIdx + 1].dance_start_ms - 40) {
      secIdx++;
      secStartBeatIdx = i;
    }
    const sec = markers[secIdx];
    const inSec = sec && dMs >= sec.dance_start_ms - 40 && dMs < sec.dance_end_ms - 40;
    const relBeat = i - secStartBeatIdx;
    const cnt = inSec ? ((relBeat % 8) + 1) : ((i % 8) + 1);
    beats[i].count = cnt;
    beats[i].is_downbeat = cnt === 1;
    beats[i].is_bar_downbeat = cnt === 1 || cnt === 5;
    beats[i].section_name = inSec ? sec.name : '';
    beats[i].section_type = inSec ? sec.type : '';
  }
  pkg.beats = beats;
  pkg.minor_markers = beats;
}

function applySingleFixOp(pkg, op) {
  if (!pkg || !op) return;
  const markers = pkg.major_markers || [];
  const beats = pkg.beats || pkg.minor_markers || [];
  const delayMs = (pkg.metadata && pkg.metadata.delay_ms) || 0;
  const barMs = getBarMsFromSong(pkg);
  const beatMs = barMs / 4;

  const shiftMarker = (m, deltaBars) => {
    const dMs = Math.round(deltaBars * barMs);
    m.dance_start_ms = Math.max(0, (m.dance_start_ms || 0) + dMs);
    m.dance_end_ms = Math.max(m.dance_start_ms + Math.round(barMs), (m.dance_end_ms || 0) + dMs);
    m.song_start_ms = Math.max(0, (m.song_start_ms || 0) + dMs);
    m.song_end_ms = Math.max(m.song_start_ms + Math.round(barMs), (m.song_end_ms || 0) + dMs);
    if (typeof m.first_bar === 'number') m.first_bar += deltaBars;
    if (typeof m.last_bar === 'number') m.last_bar += deltaBars;
  };

  if (op.type === 'relabel_section') {
    const m = markers[op.secIdx];
    if (m) {
      m.type = op.newType;
      m.name = op.newName || op.newType;
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'shift_section') {
    const delta = Number(op.deltaBars) || 0;
    if (delta !== 0 && markers[op.secIdx]) {
      if (op.cascade) {
        if (op.secIdx > 0) {
          const prev = markers[op.secIdx - 1];
          const newEnd = Math.max(prev.dance_start_ms + Math.round(barMs), markers[op.secIdx].dance_start_ms + Math.round(delta * barMs));
          if (newEnd > prev.dance_start_ms && Math.abs((newEnd - prev.dance_end_ms) / barMs) <= 4 && delta < 0) {
            prev.dance_end_ms = newEnd;
            prev.song_end_ms = Math.max(0, newEnd - delayMs);
            if (typeof prev.last_bar === 'number') {
              prev.last_bar += delta;
              prev.num_bars = Math.max(1, prev.last_bar - prev.first_bar + 1);
            }
          }
        }
        for (let i = op.secIdx; i < markers.length; i++) {
          shiftMarker(markers[i], delta);
        }
      } else {
        const m = markers[op.secIdx];
        const dMs = Math.round(delta * barMs);
        m.dance_start_ms = Math.max(0, m.dance_start_ms + dMs);
        m.song_start_ms = Math.max(0, m.song_start_ms + dMs);
        if (typeof m.first_bar === 'number') {
          m.first_bar += delta;
          m.num_bars = Math.max(1, (m.last_bar ?? m.first_bar) - m.first_bar + 1);
        }
        if (op.secIdx > 0) {
          const prev = markers[op.secIdx - 1];
          prev.dance_end_ms = m.dance_start_ms;
          prev.song_end_ms = m.song_start_ms;
          if (typeof prev.last_bar === 'number' && typeof m.first_bar === 'number') {
            prev.last_bar = m.first_bar - 1;
            prev.num_bars = Math.max(1, prev.last_bar - prev.first_bar + 1);
          }
        }
      }
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'pause_insert') {
    const pauseBars = Number(op.bars) || 1;
    const atIdx = op.secIdx;
    if (atIdx >= 0 && atIdx < markers.length) {
      if (op.cascade !== false) {
        for (let i = atIdx; i < markers.length; i++) {
          shiftMarker(markers[i], pauseBars);
        }
      } else if (atIdx > 0) {
        const prev = markers[atIdx - 1];
        const trimMs = Math.round(pauseBars * barMs);
        prev.dance_end_ms = Math.max(prev.dance_start_ms + Math.round(barMs), prev.dance_end_ms - trimMs);
        prev.song_end_ms = Math.max(0, prev.dance_end_ms - delayMs);
        if (typeof prev.last_bar === 'number') {
          prev.last_bar -= pauseBars;
          prev.num_bars = Math.max(1, prev.last_bar - prev.first_bar + 1);
        }
      }
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'pause_remove') {
    const atIdx = op.secIdx;
    if (atIdx > 0 && atIdx < markers.length) {
      const prev = markers[atIdx - 1];
      const cur = markers[atIdx];
      const gapBars = Math.max(0, Math.round((cur.dance_start_ms - prev.dance_end_ms) / barMs));
      if (gapBars > 0) {
        if (op.cascade !== false) {
          for (let i = atIdx; i < markers.length; i++) {
            shiftMarker(markers[i], -gapBars);
          }
        } else {
          prev.dance_end_ms = cur.dance_start_ms;
          prev.song_end_ms = cur.song_start_ms;
          if (typeof prev.last_bar === 'number' && typeof cur.first_bar === 'number') {
            prev.last_bar = cur.first_bar - 1;
            prev.num_bars = Math.max(1, prev.last_bar - prev.first_bar + 1);
          }
        }
        recalculateBeatsFromMarkers(pkg);
      }
    }
  } else if (op.type === 'split_section') {
    const m = markers[op.secIdx];
    const splitBars = Math.max(1, Number(op.splitBars) || 4);
    if (m && (m.num_bars || 8) > splitBars) {
      const splitDanceMs = m.dance_start_ms + Math.round(splitBars * barMs);
      const splitSongMs = m.song_start_ms + Math.round(splitBars * barMs);
      const origEndDance = m.dance_end_ms;
      const origEndSong = m.song_end_ms;
      const origLastBar = m.last_bar;
      const origNumBars = m.num_bars || Math.round((origEndDance - m.dance_start_ms) / barMs);

      m.dance_end_ms = splitDanceMs;
      m.song_end_ms = splitSongMs;
      if (typeof m.first_bar === 'number') {
        m.last_bar = m.first_bar + splitBars - 1;
      }
      m.num_bars = splitBars;

      const secondPart = {
        id: `${m.id || 'sec'}_part2_${Date.now().toString(36)}`,
        name: op.secondName || op.secondType || 'Outro',
        type: op.secondType || 'outro',
        dance_start_ms: splitDanceMs,
        dance_end_ms: origEndDance,
        song_start_ms: splitSongMs,
        song_end_ms: origEndSong,
        first_bar: typeof m.last_bar === 'number' ? m.last_bar + 1 : undefined,
        last_bar: origLastBar,
        num_bars: Math.max(1, origNumBars - splitBars)
      };
      markers.splice(op.secIdx + 1, 0, secondPart);
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'merge_section') {
    const i = op.secIdx;
    const j = op.direction === 'prev' ? i - 1 : i + 1;
    if (markers[i] && markers[j]) {
      const first = i < j ? markers[i] : markers[j];
      const second = i < j ? markers[j] : markers[i];
      first.dance_end_ms = second.dance_end_ms;
      first.song_end_ms = second.song_end_ms;
      if (typeof second.last_bar === 'number') first.last_bar = second.last_bar;
      if (typeof first.first_bar === 'number' && typeof first.last_bar === 'number') {
        first.num_bars = Math.max(1, first.last_bar - first.first_bar + 1);
      }
      markers.splice(Math.max(i, j), 1);
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'strip_intro_bars') {
    const stripBars = Math.max(1, Number(op.bars) || 1);
    const intro = markers[0];
    if (intro) {
      const dMs = Math.round(stripBars * barMs);
      intro.dance_start_ms = Math.min(intro.dance_end_ms - Math.round(barMs), intro.dance_start_ms + dMs);
      intro.song_start_ms = Math.max(0, intro.dance_start_ms - delayMs);
      if (typeof intro.first_bar === 'number') {
        intro.first_bar += stripBars;
        intro.num_bars = Math.max(1, (intro.last_bar ?? intro.first_bar) - intro.first_bar + 1);
      }
      recalculateBeatsFromMarkers(pkg);
    }
  } else if (op.type === 'phase_shift_beats') {
    const shiftBeats = Number(op.deltaBeats) || 0;
    const dMs = Math.round(shiftBeats * beatMs);
    if (Math.abs(shiftBeats % 1) > 1e-4) {
      beats.forEach((b) => {
        b.dance_ms = Math.max(0, b.dance_ms + dMs);
        b.song_ms = Math.max(0, b.song_ms + dMs);
      });
    } else {
      const intShift = Math.round(shiftBeats);
      beats.forEach((b) => {
        const nextCnt = ((((b.count || 1) - 1 - intShift) % 8) + 8) % 8 + 1;
        b.count = nextCnt;
        b.is_downbeat = nextCnt === 1;
        b.is_bar_downbeat = nextCnt === 1 || nextCnt === 5;
      });
    }
    if (op.shiftSections) {
      markers.forEach((m) => {
        m.dance_start_ms = Math.max(0, (m.dance_start_ms || 0) + dMs);
        m.dance_end_ms = Math.max(m.dance_start_ms + Math.round(beatMs), (m.dance_end_ms || 0) + dMs);
        m.song_start_ms = Math.max(0, (m.song_start_ms || 0) + dMs);
        m.song_end_ms = Math.max(m.song_start_ms + Math.round(beatMs), (m.song_end_ms || 0) + dMs);
      });
    }
  } else if (op.type === 'tempo_adjust') {
    if (op.mode === 'half' && pkg.metadata && pkg.metadata.bpm) {
      pkg.metadata.bpm = Math.round((pkg.metadata.bpm / 2) * 10) / 10;
      const kept = beats.filter((_, idx) => idx % 2 === 0).map((b, idx) => ({
        ...b,
        beat_idx: idx,
        count: (idx % 8) + 1,
        is_downbeat: idx % 8 === 0,
        is_bar_downbeat: idx % 4 === 0
      }));
      pkg.beats = kept;
      pkg.minor_markers = kept;
    } else if (op.mode === 'double' && pkg.metadata && pkg.metadata.bpm) {
      pkg.metadata.bpm = Math.round(pkg.metadata.bpm * 2 * 10) / 10;
      const doubled = [];
      for (let i = 0; i < beats.length; i++) {
        doubled.push({ ...beats[i] });
        if (i + 1 < beats.length) {
          doubled.push({
            ...beats[i],
            dance_ms: Math.round((beats[i].dance_ms + beats[i + 1].dance_ms) / 2),
            song_ms: Math.round((beats[i].song_ms + beats[i + 1].song_ms) / 2)
          });
        }
      }
      doubled.forEach((b, idx) => {
        b.beat_idx = idx;
      });
      pkg.beats = doubled;
      pkg.minor_markers = doubled;
      recalculateBeatsFromMarkers(pkg);
    } else if (op.mode === 'force_4_4' && pkg.metadata) {
      pkg.metadata.time_signature = '4/4';
      pkg.metadata.time_signature_meter = 4.0;
    } else if (op.mode === 'custom_bpm' && op.bpm > 40 && op.bpm < 260 && pkg.metadata) {
      pkg.metadata.bpm = Number(op.bpm);
    }
  } else if (op.type === 'sync_offset') {
    const dMs = Number(op.deltaMs) || 0;
    if (pkg.metadata) {
      pkg.metadata.delay_ms = (pkg.metadata.delay_ms || 0) + dMs;
    }
    beats.forEach((b) => {
      b.dance_ms = Math.max(0, (b.dance_ms || 0) + dMs);
    });
    markers.forEach((m) => {
      m.dance_start_ms = Math.max(0, (m.dance_start_ms || 0) + dMs);
      m.dance_end_ms = Math.max(m.dance_start_ms + 200, (m.dance_end_ms || 0) + dMs);
    });
  }
}

function buildEffectiveSongData(songId, basePkg) {
  const cloned = deepCloneJson(basePkg);
  const ops = getSongTrackFixes(songId);
  ops.forEach((op) => applySingleFixOp(cloned, op));
  return cloned;
}

function applyLocalTrackFix(op) {
  if (!currentSongId || !rawCurrentSongData) return;
  if (!Array.isArray(savedTrackFixes[currentSongId])) {
    savedTrackFixes[currentSongId] = [];
  }
  savedTrackFixes[currentSongId].push({
    ...op,
    createdAt: new Date().toISOString()
  });
  saveSavedTrackFixes();
  currentSongData = buildEffectiveSongData(currentSongId, rawCurrentSongData);
  setupSongData();
  resetFixWizardForSong();
  renderFixWizard();
}

async function resetLocalTrackFixes() {
  if (!currentSongId) return;
  const ops = getSongTrackFixes(currentSongId);
  if (ops.length === 0) return;
  const ok = await openConfirmDialog({
    title: 'Reset local sync fixes?',
    message: `Revert ${ops.length} local fix${ops.length === 1 ? '' : 'es'} for "${catalogSongs[currentSongId]?.title || currentSongId}" back to the default synced data?`,
    confirmText: 'Reset Fixes'
  });
  if (!ok) return;
  delete savedTrackFixes[currentSongId];
  saveSavedTrackFixes();
  if (rawCurrentSongData) {
    currentSongData = deepCloneJson(rawCurrentSongData);
    setupSongData();
  }
  resetFixWizardForSong();
  renderFixWizard();
}

function buildGithubIssueMarkdown(songId) {
  const songMeta = catalogSongs[songId] || {};
  const ops = getSongTrackFixes(songId);
  const meta = (currentSongData && currentSongData.metadata) || {};
  const slug = getSongSlugFromMeta(songMeta);
  const pageUrl = songMeta.artist_id && slug
    ? `https://kchoreo.com/${encodeURIComponent(songMeta.artist_id)}/${encodeURIComponent(slug)}/`
    : '';
  const lines = [
    `### Sync / Metadata Fix Report: ${songMeta.artist || ''} — ${songMeta.title || songId}`,
    '',
    `- **Song ID:** \`${songId}\``,
    ...(pageUrl ? [`- **Page URL:** ${pageUrl}`] : []),
    `- **YouTube ID:** \`${songMeta.youtube_id || meta.youtube_id || 'N/A'}\``,
    `- **Current BPM / Meter:** \`${meta.bpm || songMeta.bpm || '?'} BPM\` (${meta.time_signature || '4/4'})`,
    '',
    '#### Diagnosed Issues & Proposed Fixes',
    ...ops.map((op, i) => `${i + 1}. **${op.label || op.type}**${op.note ? ` — ${op.note}` : ''}`),
    '',
    '#### Structured Fix Payload',
    '```json',
    JSON.stringify({ song_id: songId, youtube_id: songMeta.youtube_id || meta.youtube_id || '', fixes: ops }, null, 2),
    '```'
  ];
  return lines.join('\n');
}

function buildGithubIssueUrl(songId) {
  const songMeta = catalogSongs[songId] || {};
  const artist = (songMeta.artist || '').trim();
  const titleText = (songMeta.title || songId || 'Track').trim();
  const issueTitle = `[Sync Fix] ${artist ? `${artist} – ` : ''}${titleText}`;
  let body = buildGithubIssueMarkdown(songId);
  const MAX_BODY_CHARS = 6200;
  if (body.length > MAX_BODY_CHARS) {
    body = `${body.slice(0, MAX_BODY_CHARS)}\n\n*(Report truncated to fit URL length — click "Copy Markdown" in Studio to paste the full JSON payload.)*`;
  }
  const params = new URLSearchParams({
    labels: 'sync-fix',
    title: issueTitle,
    body
  });
  return `https://github.com/${KCHOREO_GITHUB_REPO}/issues/new?${params.toString()}`;
}

function openFixGithubIssue(songId = currentSongId) {
  if (!songId) return;
  const url = buildGithubIssueUrl(songId);
  window.open(url, '_blank', 'noopener,noreferrer');
}

function copyFixIssueMarkdown(triggerBtn = studioFixCopyIssueBtn) {
  if (!currentSongId) return;
  const md = buildGithubIssueMarkdown(currentSongId);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(md).then(() => {
      const btn = triggerBtn || studioFixCopyIssueBtn;
      if (btn) {
        const old = btn.innerHTML;
        btn.textContent = '✓ Copied!';
        setTimeout(() => {
          if (btn) btn.innerHTML = old;
        }, 1600);
      }
    }).catch(() => {});
  }
}

function initStudioFixWizard() {
  loadSavedTrackFixes();
  if (studioFixGithubIssueBtn) {
    studioFixGithubIssueBtn.addEventListener('click', () => openFixGithubIssue());
  }
  if (studioFixCopyIssueBtn) {
    studioFixCopyIssueBtn.addEventListener('click', () => copyFixIssueMarkdown(studioFixCopyIssueBtn));
  }
  if (studioFixResetBtn) {
    studioFixResetBtn.addEventListener('click', () => resetLocalTrackFixes());
  }
}

function resetFixWizardForSong() {
  fixWizardState = { step: 'root', category: null, targetIdx: null, targetIsGap: false, subAction: null };
}

function updateFixOverrideIndicators() {
  const ops = currentSongId ? getSongTrackFixes(currentSongId) : [];
  const hasOps = ops.length > 0;
  if (studioFixActiveDot) studioFixActiveDot.classList.toggle('hidden', !hasOps);
  if (studioMobileFixDot) studioMobileFixDot.classList.toggle('hidden', !hasOps);
  if (studioFixOverrideBanner) studioFixOverrideBanner.classList.toggle('hidden', !hasOps);
  if (studioFixOverrideSummary && hasOps) {
    studioFixOverrideSummary.textContent = ops.map((o) => o.label || o.type).join(' · ');
  }
}

function renderFixWizard() {
  updateFixOverrideIndicators();
  if (!studioFixWizardHost) return;
  studioFixWizardHost.innerHTML = '';

  if (!currentSongId || !currentSongData) {
    studioFixWizardHost.innerHTML = '<p class="fix-step-sub">Open a choreography in Studio to inspect or adjust its beat grid and sections.</p>';
    return;
  }

  const markers = currentSongData.major_markers || [];
  const barMs = getBarMsFromSong(currentSongData);
  const meta = currentSongData.metadata || {};

  const renderBackHeader = (title, sub = '', onBack = null) => {
    const head = document.createElement('div');
    head.className = 'fix-step-header';
    head.innerHTML = `<span class="fix-step-title">${escapeHtml(title)}</span>`;
    if (onBack) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'inline-link-btn';
      backBtn.textContent = '← Back';
      backBtn.addEventListener('click', onBack);
      head.appendChild(backBtn);
    }
    studioFixWizardHost.appendChild(head);
    if (sub) {
      const subEl = document.createElement('p');
      subEl.className = 'fix-step-sub';
      subEl.textContent = sub;
      studioFixWizardHost.appendChild(subEl);
    }
  };

  // STEP 1: Root Question — What feels wrong?
  if (fixWizardState.step === 'root') {
    renderBackHeader(
      'What feels wrong on this track?',
      'Pick an area below — fixes apply live in your browser and generate a clean GitHub issue report.'
    );
    const list = document.createElement('div');
    list.className = 'fix-choice-list';
    const options = [
      { id: 'section', icon: '🎯', title: 'Section boundary, label, or pause', desc: 'Mislabeled part, 1–2 bar pause misplaced/missing, early/late section, or split/merge' },
      { id: 'phase', icon: '🥁', title: '8-Count / Beat 1 phase is shifted', desc: 'e.g. Beat 3, Beat 5, Beat 6, or Beat 10 is actually Count 1' },
      { id: 'tempo', icon: '⚡', title: 'Tempo (BPM) or Time Signature', desc: 'Double/half BPM, false 3/4 meter, or mid-song tempo change' },
      { id: 'sync', icon: '🔊', title: 'Video-to-Audio sync offset', desc: 'Beats hit slightly early or late relative to the dance video' },
      { id: 'video', icon: '🎬', title: 'Video or credit metadata', desc: 'Moving ver., intro logo/skit, cover video, or choreographer credit' }
    ];
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fix-choice-btn';
      btn.innerHTML = `<span class="fix-choice-icon">${opt.icon}</span><span class="fix-choice-copy"><strong>${escapeHtml(opt.title)}</strong><span>${escapeHtml(opt.desc)}</span></span>`;
      btn.addEventListener('click', () => {
        fixWizardState = { step: opt.id, category: opt.id, targetIdx: null, targetIsGap: false, subAction: null };
        renderFixWizard();
      });
      list.appendChild(btn);
    });
    studioFixWizardHost.appendChild(list);

    const ops = getSongTrackFixes(currentSongId);
    if (ops.length > 0) {
      const prev = document.createElement('pre');
      prev.className = 'fix-issue-preview';
      prev.textContent = buildGithubIssueMarkdown(currentSongId);
      studioFixWizardHost.appendChild(prev);

      const actionsRow = document.createElement('div');
      actionsRow.className = 'fix-issue-actions';

      const ghBtn = document.createElement('button');
      ghBtn.type = 'button';
      ghBtn.className = 'inline-add-btn fix-github-btn';
      ghBtn.textContent = 'Open GitHub Issue ↗';
      ghBtn.title = `Open a pre-filled GitHub issue on ${KCHOREO_GITHUB_REPO}`;
      ghBtn.addEventListener('click', () => openFixGithubIssue(currentSongId));

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'inline-add-btn';
      copyBtn.innerHTML = `${kcIcon('copy')} Copy Markdown`;
      copyBtn.title = 'Copy structured Markdown issue report';
      copyBtn.addEventListener('click', () => copyFixIssueMarkdown(copyBtn));

      actionsRow.appendChild(ghBtn);
      actionsRow.appendChild(copyBtn);
      studioFixWizardHost.appendChild(actionsRow);
    }
    return;
  }

  // PATH 1A: Pick Section OR Gap/Pause
  if (fixWizardState.step === 'section') {
    renderBackHeader(
      'Which section or pause looks wrong?',
      'Sections with 2 mod 4 bars are highlighted as common alignment clues.',
      () => {
        fixWizardState = { step: 'root', category: null, targetIdx: null, targetIsGap: false, subAction: null };
        renderFixWizard();
      }
    );
    const list = document.createElement('div');
    list.className = 'fix-choice-list';

    markers.forEach((m, idx) => {
      // Gap/pause slot before this section
      if (idx > 0) {
        const prevM = markers[idx - 1];
        const gapBars = Math.max(0, Math.round((m.dance_start_ms - prevM.dance_end_ms) / barMs));
        const gapBtn = document.createElement('button');
        gapBtn.type = 'button';
        gapBtn.className = 'fix-sec-row is-gap-row';
        gapBtn.innerHTML = `<span>⏸️ ${gapBars > 0 ? `${gapBars}-bar pause` : 'Boundary'} before ${escapeHtml(m.name)}</span><span class="fix-sec-meta">${gapBars > 0 ? `${gapBars}b gap` : '+ pause'}</span>`;
        gapBtn.addEventListener('click', () => {
          fixWizardState = { step: 'section_action', category: 'section', targetIdx: idx, targetIsGap: true, subAction: 'pause' };
          renderFixWizard();
        });
        list.appendChild(gapBtn);
      }

      const nb = m.num_bars || Math.max(1, Math.round((m.dance_end_ms - m.dance_start_ms) / barMs));
      const isMod4Warn = nb >= 6 && nb % 4 === 2 && m.type !== 'intro' && m.type !== 'outro';
      const secBtn = document.createElement('button');
      secBtn.type = 'button';
      secBtn.className = 'fix-sec-row';
      secBtn.innerHTML = `
        <strong>${escapeHtml(m.name)}</strong>
        <span class="fix-sec-meta">
          ${isMod4Warn ? '<span class="fix-mod4-warn" title="2 mod 4 bars — often indicates a 1-2 bar pause or boundary shift">2 mod 4</span>' : ''}
          ${nb}b · ${formatTime((m.dance_start_ms || 0) / 1000)}
        </span>
      `;
      secBtn.addEventListener('click', () => {
        fixWizardState = { step: 'section_action', category: 'section', targetIdx: idx, targetIsGap: false, subAction: null };
        renderFixWizard();
      });
      list.appendChild(secBtn);
    });
    studioFixWizardHost.appendChild(list);
    return;
  }

  // PATH 1B: Smart Follow-Up on Chosen Section or Gap
  if (fixWizardState.step === 'section_action') {
    const idx = fixWizardState.targetIdx;
    const m = markers[idx];
    if (!m) {
      resetFixWizardForSong();
      renderFixWizard();
      return;
    }

    if (!fixWizardState.subAction) {
      renderBackHeader(
        `What's wrong with "${m.name}"?`,
        `Current: ${m.num_bars || '?'} bars starting at ${formatTime((m.dance_start_ms || 0) / 1000)}.`,
        () => {
          fixWizardState.step = 'section';
          renderFixWizard();
        }
      );
      const actions = [
        { id: 'shift', icon: '↔️', title: 'Starts too early or too late', desc: 'Shift by ±1, ±2, or ±4 bars (just this section or cascade all following)' },
        { id: 'relabel', icon: '🏷️', title: 'Mislabeled section type', desc: 'Change to Intro, Verse, Pre-Chorus, Chorus, Post-Chorus, Bridge, Dance Break, Outro' },
        { id: 'pause', icon: '⏸️', title: 'Pause / 1–2 bar gap issue', desc: 'Insert, resize, or remove a 1–2 bar pause before this section' },
        { id: 'split_merge', icon: '✂️', title: 'Split or merge section', desc: 'Split into two sections (e.g. Post-Chorus + Outro) or merge with neighbor' }
      ];
      if (idx === 0) {
        actions.unshift({ id: 'strip_intro', icon: '🚫', title: 'Opening bars aren’t music (logo / skit)', desc: 'Trim leading non-music intro bars' });
      }
      const list = document.createElement('div');
      list.className = 'fix-choice-list';
      actions.forEach((a) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fix-choice-btn';
        btn.innerHTML = `<span class="fix-choice-icon">${a.icon}</span><span class="fix-choice-copy"><strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.desc)}</span></span>`;
        btn.addEventListener('click', () => {
          fixWizardState.subAction = a.id;
          renderFixWizard();
        });
        list.appendChild(btn);
      });
      studioFixWizardHost.appendChild(list);
      return;
    }

    // Sub-action UIs
    const backToActions = () => {
      if (fixWizardState.targetIsGap) {
        fixWizardState.step = 'section';
      } else {
        fixWizardState.subAction = null;
      }
      renderFixWizard();
    };

    if (fixWizardState.subAction === 'shift') {
      renderBackHeader(`Shift "${m.name}"`, 'Choose how many bars early/late this section starts and whether later sections should shift with it.', backToActions);
      let chosenDelta = 1;
      let cascade = true;

      const dirRow = document.createElement('div');
      dirRow.className = 'fix-btn-grid';
      [
        { val: -2, txt: '← 2 bars earlier' },
        { val: -1, txt: '← 1 bar earlier' },
        { val: 1, txt: '1 bar later →' },
        { val: 2, txt: '2 bars later →' },
        { val: -4, txt: '← 4 bars earlier' },
        { val: 4, txt: '4 bars later →' }
      ].forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `fix-pill-btn${opt.val === chosenDelta ? ' active' : ''}`;
        b.textContent = opt.txt;
        b.addEventListener('click', () => {
          chosenDelta = opt.val;
          dirRow.querySelectorAll('.fix-pill-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
        });
        dirRow.appendChild(b);
      });
      studioFixWizardHost.appendChild(dirRow);

      const scopeWrap = document.createElement('label');
      scopeWrap.style.cssText = 'display:flex; align-items:center; gap:7px; font-size:11.5px; color:#e2e8f0; cursor:pointer;';
      scopeWrap.innerHTML = '<input type="checkbox" checked /> Shift all following sections too (recommended)';
      const cb = scopeWrap.querySelector('input');
      cb.addEventListener('change', () => { cascade = cb.checked; });
      studioFixWizardHost.appendChild(scopeWrap);

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'fix-primary-btn';
      applyBtn.textContent = 'Apply Shift Live';
      applyBtn.addEventListener('click', () => {
        applyLocalTrackFix({
          type: 'shift_section',
          secIdx: idx,
          sectionName: m.name,
          deltaBars: chosenDelta,
          cascade,
          label: `Shift ${m.name} ${chosenDelta > 0 ? `+${chosenDelta}` : chosenDelta}b${cascade ? ' (cascade)' : ''}`
        });
      });
      studioFixWizardHost.appendChild(applyBtn);
      return;
    }

    if (fixWizardState.subAction === 'relabel') {
      renderBackHeader(`Relabel "${m.name}"`, 'Pick the correct section type:', backToActions);
      const grid = document.createElement('div');
      grid.className = 'fix-btn-grid';
      [
        ['intro', 'Intro'],
        ['verse', 'Verse'],
        ['pre-chorus', 'Pre-Chorus'],
        ['chorus', 'Chorus'],
        ['post-chorus', 'Post-Chorus'],
        ['bridge', 'Bridge'],
        ['dance-break', 'Dance Break'],
        ['outro', 'Outro']
      ].forEach(([tKey, tLabel]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `fix-pill-btn${m.type === tKey ? ' active' : ''}`;
        b.textContent = tLabel;
        b.addEventListener('click', () => {
          applyLocalTrackFix({
            type: 'relabel_section',
            secIdx: idx,
            oldName: m.name,
            newType: tKey,
            newName: tLabel,
            label: `Relabel ${m.name} → ${tLabel}`
          });
        });
        grid.appendChild(b);
      });
      studioFixWizardHost.appendChild(grid);
      return;
    }

    if (fixWizardState.subAction === 'pause') {
      const prevM = idx > 0 ? markers[idx - 1] : null;
      const curGap = prevM ? Math.max(0, Math.round((m.dance_start_ms - prevM.dance_end_ms) / barMs)) : 0;
      renderBackHeader(
        `Pause before "${m.name}"`,
        curGap > 0 ? `Currently has a ${curGap}-bar pause before ${m.name}.` : `Currently starts immediately with no pause.`,
        backToActions
      );
      const list = document.createElement('div');
      list.className = 'fix-choice-list';
      [
        { label: `Insert 1-bar pause before ${m.name} (shift rest later)`, op: { type: 'pause_insert', secIdx: idx, bars: 1, cascade: true, label: `+1b pause before ${m.name}` } },
        { label: `Insert 2-bar pause before ${m.name} (shift rest later)`, op: { type: 'pause_insert', secIdx: idx, bars: 2, cascade: true, label: `+2b pause before ${m.name}` } },
        { label: `Carve 1-bar pause from end of ${prevM ? prevM.name : 'previous section'}`, op: { type: 'pause_insert', secIdx: idx, bars: 1, cascade: false, label: `Carve 1b pause before ${m.name}` } },
        ...(curGap > 0
          ? [{ label: `Remove existing ${curGap}-bar pause (pull ${m.name} earlier)`, op: { type: 'pause_remove', secIdx: idx, cascade: true, label: `Remove ${curGap}b pause before ${m.name}` } }]
          : [])
      ].forEach((row) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fix-pill-btn';
        b.style.textAlign = 'left';
        b.textContent = row.label;
        b.addEventListener('click', () => applyLocalTrackFix(row.op));
        list.appendChild(b);
      });
      studioFixWizardHost.appendChild(list);
      return;
    }

    if (fixWizardState.subAction === 'split_merge') {
      const nb = m.num_bars || Math.max(2, Math.round((m.dance_end_ms - m.dance_start_ms) / barMs));
      renderBackHeader(`Split or Merge "${m.name}" (${nb}b)`, 'Split into two consecutive sections or merge with a neighbor:', backToActions);

      const box = document.createElement('div');
      box.className = 'fix-preview-box';
      box.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:7px;">
          <label style="font-size:11px; font-weight:700;">First half length (bars):
            <input type="number" id="fixSplitBarsInput" min="1" max="${Math.max(1, nb - 1)}" value="${Math.max(1, Math.min(nb - 1, Math.floor(nb / 2)))}" style="width:60px; margin-left:6px; background:#0a0c10; border:1px solid var(--border-medium); color:#fff; border-radius:5px; padding:3px 6px;" />
          </label>
          <label style="font-size:11px; font-weight:700;">Second half label:
            <select id="fixSplitTypeSelect" class="inline-select" style="margin-left:6px;">
              <option value="outro">Outro</option>
              <option value="post-chorus">Post-Chorus</option>
              <option value="bridge">Bridge</option>
              <option value="verse">Verse</option>
              <option value="pre-chorus">Pre-Chorus</option>
              <option value="chorus">Chorus</option>
              <option value="dance-break">Dance Break</option>
              <option value="intro">Intro 2</option>
            </select>
          </label>
          <button type="button" id="fixDoSplitBtn" class="fix-primary-btn">✂️ Split Section Live</button>
        </div>
      `;
      box.querySelector('#fixDoSplitBtn')?.addEventListener('click', () => {
        const sb = parseInt(box.querySelector('#fixSplitBarsInput')?.value || '4', 10);
        const sel = box.querySelector('#fixSplitTypeSelect');
        const sType = sel ? sel.value : 'outro';
        const sName = sel ? sel.options[sel.selectedIndex].text : 'Outro';
        applyLocalTrackFix({
          type: 'split_section',
          secIdx: idx,
          splitBars: sb,
          secondType: sType,
          secondName: sName,
          label: `Split ${m.name} at ${sb}b → +${sName}`
        });
      });
      studioFixWizardHost.appendChild(box);

      const mergeRow = document.createElement('div');
      mergeRow.className = 'fix-btn-grid';
      if (idx > 0) {
        const bPrev = document.createElement('button');
        bPrev.type = 'button';
        bPrev.className = 'fix-pill-btn';
        bPrev.textContent = `Merge ← ${markers[idx - 1].name}`;
        bPrev.addEventListener('click', () =>
          applyLocalTrackFix({ type: 'merge_section', secIdx: idx, direction: 'prev', label: `Merge ${m.name} into ${markers[idx - 1].name}` })
        );
        mergeRow.appendChild(bPrev);
      }
      if (idx + 1 < markers.length) {
        const bNext = document.createElement('button');
        bNext.type = 'button';
        bNext.className = 'fix-pill-btn';
        bNext.textContent = `Merge → ${markers[idx + 1].name}`;
        bNext.addEventListener('click', () =>
          applyLocalTrackFix({ type: 'merge_section', secIdx: idx, direction: 'next', label: `Merge ${m.name} + ${markers[idx + 1].name}` })
        );
        mergeRow.appendChild(bNext);
      }
      if (mergeRow.children.length > 0) studioFixWizardHost.appendChild(mergeRow);
      return;
    }

    if (fixWizardState.subAction === 'strip_intro') {
      renderBackHeader('Strip non-music opening bars', 'Trim intro logo / talking skit bars from the beginning of Intro:', backToActions);
      const grid = document.createElement('div');
      grid.className = 'fix-btn-grid';
      [1, 2, 3, 4].forEach((bCnt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fix-pill-btn';
        b.textContent = `Trim first ${bCnt} bar${bCnt === 1 ? '' : 's'}`;
        b.addEventListener('click', () =>
          applyLocalTrackFix({ type: 'strip_intro_bars', bars: bCnt, label: `Trim first ${bCnt} non-music bar(s)` })
        );
        grid.appendChild(b);
      });
      studioFixWizardHost.appendChild(grid);
      return;
    }
  }

  // PATH 2: 8-Count / Beat Phase
  if (fixWizardState.step === 'phase') {
    renderBackHeader(
      'Which beat is actually Count 1?',
      'Applies instantaneously to your live 8-count HUD.',
      () => {
        fixWizardState.step = 'root';
        renderFixWizard();
      }
    );
    let shiftSections = true;
    const scopeWrap = document.createElement('label');
    scopeWrap.style.cssText = 'display:flex; align-items:center; gap:7px; font-size:11.5px; color:#e2e8f0; cursor:pointer;';
    scopeWrap.innerHTML = '<input type="checkbox" checked /> Shift section boundaries with Beat 1';
    const cb = scopeWrap.querySelector('input');
    cb.addEventListener('change', () => { shiftSections = cb.checked; });
    studioFixWizardHost.appendChild(scopeWrap);

    const list = document.createElement('div');
    list.className = 'fix-choice-list';
    [
      { delta: 2, title: 'Beat 3 is actually Beat 1 (+2 beats)', desc: 'Half-bar / 2-beat phase shift' },
      { delta: 4, title: 'Beat 5 is actually Beat 1 (+4 beats / 1 bar)', desc: 'Swaps counts 1–4 and 5–8' },
      { delta: 5, title: 'Beat 6 is actually Beat 1 (+5 beats)', desc: 'Off-phase downbeat lock' },
      { delta: -2, title: 'Grid is 2 beats ahead (-2 beats)', desc: 'Pull counts 2 beats earlier' },
      { delta: 0.5, title: 'Half-beat / upbeat off (+0.5 beat)', desc: 'Off-beat snare lock' }
    ].forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fix-choice-btn';
      btn.innerHTML = `<span class="fix-choice-copy"><strong>${escapeHtml(p.title)}</strong><span>${escapeHtml(p.desc)}</span></span>`;
      btn.addEventListener('click', () =>
        applyLocalTrackFix({
          type: 'phase_shift_beats',
          deltaBeats: p.delta,
          shiftSections,
          label: `Phase shift ${p.delta > 0 ? `+${p.delta}` : p.delta} beats`
        })
      );
      list.appendChild(btn);
    });
    studioFixWizardHost.appendChild(list);

    const customRow = document.createElement('div');
    customRow.className = 'inline-label-adder';
    customRow.innerHTML = `
      <input type="number" step="0.5" id="fixCustomBeatShift" placeholder="Custom beats (e.g. +9 or -3)" />
      <button type="button" id="fixApplyCustomBeatShift" class="inline-add-btn">Apply</button>
    `;
    customRow.querySelector('#fixApplyCustomBeatShift')?.addEventListener('click', () => {
      const val = parseFloat(customRow.querySelector('#fixCustomBeatShift')?.value || '0');
      if (!val || Number.isNaN(val)) return;
      applyLocalTrackFix({
        type: 'phase_shift_beats',
        deltaBeats: val,
        shiftSections,
        label: `Custom beat shift ${val > 0 ? `+${val}` : val} beats`
      });
    });
    studioFixWizardHost.appendChild(customRow);
    return;
  }

  // PATH 3: Tempo / BPM / Time Signature
  if (fixWizardState.step === 'tempo') {
    const curBpm = meta.bpm || 120;
    renderBackHeader(
      `Tempo & Meter (${curBpm.toFixed(1)} BPM, ${meta.time_signature || '4/4'})`,
      'Fix double/half tempo detection, wrong meter, or flag a tempo change:',
      () => {
        fixWizardState.step = 'root';
        renderFixWizard();
      }
    );
    const list = document.createElement('div');
    list.className = 'fix-choice-list';
    [
      { label: `Double-counted → use ${(curBpm / 2).toFixed(1)} BPM (½×)`, op: { type: 'tempo_adjust', mode: 'half', label: `Halve BPM → ${(curBpm / 2).toFixed(1)}` } },
      { label: `Half-counted → use ${(curBpm * 2).toFixed(1)} BPM (2×)`, op: { type: 'tempo_adjust', mode: 'double', label: `Double BPM → ${(curBpm * 2).toFixed(1)}` } },
      { label: 'False 3/4 meter → force 4/4 Time', op: { type: 'tempo_adjust', mode: 'force_4_4', label: 'Force 4/4 Time Signature' } },
      { label: 'Flag track as multi-tempo (mid-song BPM change)', op: { type: 'metadata_report', category: 'tempo_change', label: 'Multi-tempo track flag', note: 'Contains a section at a different BPM than the main groove.' } }
    ].forEach((row) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fix-pill-btn';
      b.style.textAlign = 'left';
      b.textContent = row.label;
      b.addEventListener('click', () => applyLocalTrackFix(row.op));
      list.appendChild(b);
    });
    studioFixWizardHost.appendChild(list);

    const customBpmRow = document.createElement('div');
    customBpmRow.className = 'inline-label-adder';
    customBpmRow.innerHTML = `
      <input type="number" step="0.5" min="50" max="240" id="fixCustomBpmInput" placeholder="Exact BPM (e.g. 172)" />
      <button type="button" id="fixApplyCustomBpm" class="inline-add-btn">Set BPM</button>
    `;
    customBpmRow.querySelector('#fixApplyCustomBpm')?.addEventListener('click', () => {
      const val = parseFloat(customBpmRow.querySelector('#fixCustomBpmInput')?.value || '0');
      if (val >= 50 && val <= 240) {
        applyLocalTrackFix({ type: 'tempo_adjust', mode: 'custom_bpm', bpm: val, label: `Custom BPM → ${val}` });
      }
    });
    studioFixWizardHost.appendChild(customBpmRow);
    return;
  }

  // PATH 4: Video-Audio Sync Offset
  if (fixWizardState.step === 'sync') {
    const curDelay = (meta.delay_ms || 0);
    renderBackHeader(
      `Video-Audio Offset (${curDelay >= 0 ? '+' : ''}${Math.round(curDelay)} ms)`,
      'Nudge beat timestamps earlier (−ms) or later (+ms) while playing to lock tightly onto the dance video:',
      () => {
        fixWizardState.step = 'root';
        renderFixWizard();
      }
    );
    const nudgeGrid = document.createElement('div');
    nudgeGrid.className = 'fix-nudge-row';
    [-250, -100, -50, -25, 25, 50, 100, 250].forEach((ms) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fix-pill-btn';
      b.textContent = `${ms > 0 ? '+' : ''}${ms}ms`;
      b.addEventListener('click', () =>
        applyLocalTrackFix({ type: 'sync_offset', deltaMs: ms, label: `Sync offset ${ms > 0 ? `+${ms}` : ms}ms` })
      );
      nudgeGrid.appendChild(b);
    });
    studioFixWizardHost.appendChild(nudgeGrid);
    return;
  }

  // PATH 5: Video / Metadata Report
  if (fixWizardState.step === 'video') {
    renderBackHeader(
      'Video or Metadata Issue',
      'Tag what needs attention — saved locally and included in your copyable GitHub issue report:',
      () => {
        fixWizardState.step = 'root';
        renderFixWizard();
      }
    );
    let chosenKind = 'Moving ver. / non-fixed camera';
    const select = document.createElement('select');
    select.className = 'inline-select';
    [
      'Moving ver. / non-fixed camera',
      'Missing or wrong choreographer credit',
      'Cover / choreographer draft (not artist)',
      'Intro logo / talking skit included in music',
      'Wrong or unavailable YouTube video'
    ].forEach((txt) => {
      const opt = document.createElement('option');
      opt.value = txt;
      opt.textContent = txt;
      select.appendChild(opt);
    });
    select.addEventListener('change', () => { chosenKind = select.value; });
    studioFixWizardHost.appendChild(select);

    const detail = document.createElement('textarea');
    detail.className = 'inline-note-textarea';
    detail.rows = 3;
    detail.placeholder = 'Optional details (e.g. choreographer name, better dance practice YouTube URL, exact timestamps)...';
    studioFixWizardHost.appendChild(detail);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'fix-primary-btn';
    submitBtn.textContent = 'Save Report & Generate Issue';
    submitBtn.addEventListener('click', () => {
      applyLocalTrackFix({
        type: 'metadata_report',
        category: chosenKind,
        label: chosenKind,
        note: detail.value.trim()
      });
    });
    studioFixWizardHost.appendChild(submitBtn);
  }
}

// ============================================================
// Light / Dark Theme Toggle (<meta name="color-scheme"> + OS Sync)
// ============================================================
function getSystemColorScheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyColorSchemeMeta(storedScheme) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) return;
  if (storedScheme === 'light' || storedScheme === 'dark') {
    meta.content = storedScheme;
  } else {
    meta.content = 'light dark';
  }
}

function initThemeToggle() {
  try {
    applyColorSchemeMeta(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY));
  } catch (e) {
    applyColorSchemeMeta(null);
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      let stored = null;
      try {
        stored = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
      } catch (e) {}
      const sysScheme = getSystemColorScheme();
      const rendered = stored === 'light' || stored === 'dark' ? stored : sysScheme;
      const target = rendered === 'dark' ? 'light' : 'dark';

      try {
        if (target === sysScheme) {
          localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
          applyColorSchemeMeta(null);
        } else {
          localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, target);
          applyColorSchemeMeta(target);
        }
      } catch (e) {
        applyColorSchemeMeta(target);
      }
    });
  }

  window.addEventListener('storage', (e) => {
    if (e.key === COLOR_SCHEME_STORAGE_KEY) {
      applyColorSchemeMeta(e.newValue);
    }
  });
}

// ============================================================
// Multi-Version Dance Practice Switcher & Error Fallback Controls
// ============================================================
function renderStudioVersionSelector(songMeta) {
  if (!studioVersionWrap || !studioVersionSelect) return;
  const versions = songMeta && Array.isArray(songMeta.dance_practice_versions) ? songMeta.dance_practice_versions : [];
  if (versions.length < 2) {
    studioVersionWrap.classList.add('hidden');
    studioVersionSelect.innerHTML = '';
    if (altVersionBadge) altVersionBadge.classList.add('hidden');
    return;
  }

  studioVersionWrap.classList.remove('hidden');
  studioVersionSelect.innerHTML = '';
  versions.forEach((v, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    const defaultHint = v.is_default ? ' (Default)' : '';
    opt.textContent = `${v.label || `Version ${idx + 1}`}${defaultHint}`;
    studioVersionSelect.appendChild(opt);
  });
  studioVersionSelect.value = String(activeVideoVersionIdx);
  if (altVersionBadge) {
    const activeVer = versions[activeVideoVersionIdx];
    const isAlt = Boolean(activeVer && !activeVer.is_default);
    altVersionBadge.classList.toggle('hidden', !isAlt);
    if (isAlt) {
      altVersionBadge.innerHTML = `${kcIcon('video', 'kc-icon-sm')} ${escapeHtml(activeVer.label || 'Alt Version')}`;
    }
  }
}

function switchStudioVideoVersion(verIdx) {
  if (!currentSongId || !catalogSongs[currentSongId]) return;
  const songMeta = catalogSongs[currentSongId];
  const versions = Array.isArray(songMeta.dance_practice_versions) ? songMeta.dance_practice_versions : [];
  if (verIdx < 0 || verIdx >= versions.length) return;

  let prevTime = 0;
  let wasPlaying = false;
  if (isYtReady && ytPlayer) {
    try {
      if (typeof ytPlayer.getCurrentTime === 'function') {
        prevTime = Math.max(0, ytPlayer.getCurrentTime() || 0);
      }
      if (typeof ytPlayer.getPlayerState === 'function') {
        wasPlaying = ytPlayer.getPlayerState() === YT.PlayerState.PLAYING;
      }
    } catch (e) {}
  }

  const activeSpeedBtn = document.querySelector('#speedButtons .btn-mini.active, #speedButtons .btn.active');
  const savedSpeed = activeSpeedBtn ? parseFloat(activeSpeedBtn.dataset.speed) : 1.0;

  activeVideoVersionIdx = verIdx;
  const chosen = versions[verIdx];
  activeVideoYoutubeId = chosen.youtube_id || songMeta.youtube_id || '';
  lastRenderedDuration = 0;
  hideVideoErrorOverlay();

  if (studioVersionSelect) studioVersionSelect.value = String(verIdx);
  if (altVersionBadge) {
    const isAlt = !chosen.is_default;
    altVersionBadge.classList.toggle('hidden', !isAlt);
    if (isAlt) altVersionBadge.innerHTML = `${kcIcon('video', 'kc-icon-sm')} ${escapeHtml(chosen.label || 'Alt Version')}`;
  }

  if (isYtReady && ytPlayer && activeVideoYoutubeId) {
    pendingVersionSpeed = (!Number.isNaN(savedSpeed) && savedSpeed !== 1.0) ? savedSpeed : null;
    if (wasPlaying) {
      ytPlayer.loadVideoById({ videoId: activeVideoYoutubeId, startSeconds: prevTime });
      if (playPauseIcon) playPauseIcon.textContent = '⏸';
    } else {
      ytPlayer.cueVideoById({ videoId: activeVideoYoutubeId, startSeconds: prevTime });
      if (playPauseIcon) playPauseIcon.textContent = '▶';
    }
    disableCaptions();
    if (pendingVersionSpeed && typeof ytPlayer.setPlaybackRate === 'function') {
      try {
        ytPlayer.setPlaybackRate(pendingVersionSpeed);
      } catch (e) {}
    }
  }
}

function initStudioVersionAndErrorControls() {
  if (studioVersionSelect) {
    studioVersionSelect.addEventListener('change', (e) => {
      const idx = parseInt(e.target.value, 10);
      if (!Number.isNaN(idx)) switchStudioVideoVersion(idx);
    });
  }

  if (headerSourcesBtn) {
    headerSourcesBtn.addEventListener('click', () => {
      if (currentSongId) openSongSourcesModal(currentSongId);
    });
  }

  if (videoErrorSwitchVerBtn) {
    videoErrorSwitchVerBtn.addEventListener('click', () => {
      if (!currentSongId || !catalogSongs[currentSongId]) return;
      const versions = catalogSongs[currentSongId].dance_practice_versions || [];
      if (versions.length < 2) return;
      const nextIdx = (activeVideoVersionIdx + 1) % versions.length;
      switchStudioVideoVersion(nextIdx);
    });
  }

  if (videoErrorReportBtn) {
    videoErrorReportBtn.addEventListener('click', () => {
      if (isMobileViewport()) {
        mobileStudioDockOpen = true;
        mobileStudioDockTab = 'fix';
      } else {
        isStudioRightCollapsed = false;
        try {
          localStorage.setItem(STUDIO_RIGHT_COLLAPSED_KEY, '0');
        } catch (e) {}
      }
      syncStudioWorkspaceRailClasses();
      switchStudioRightTab('fix');
      fixWizardState = { step: 'video', category: 'video', targetIdx: null, targetIsGap: false, subAction: null };
      renderFixWizard();
    });
  }
}

// ============================================================
// On-Demand Lazy-Loaded Primary Source Citations Modal
// ============================================================
async function loadSourcesOnce() {
  if (sourcesDataCache) return sourcesDataCache;
  if (!sourcesLoadPromise) {
    sourcesLoadPromise = fetch(withAssetVersion('sources.json'))
      .then((res) => (res.ok ? res.json() : { songs: {}, choreographers: {} }))
      .then((data) => {
        sourcesDataCache = data || { songs: {}, choreographers: {} };
        return sourcesDataCache;
      })
      .catch((err) => {
        console.warn('Could not load sources.json:', err);
        sourcesDataCache = { songs: {}, choreographers: {} };
        return sourcesDataCache;
      });
  }
  return sourcesLoadPromise;
}

function renderSourcesListHtml(sources) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return '<p style="font-size:13px; color:var(--text-secondary);">No primary source citations are recorded for this entry yet.</p>';
  }
  return `<div class="source-citation-list">${sources
    .map((src) => {
      const badge = src.source_type ? `<span class="source-type-badge">${escapeHtml(src.source_type)}</span>` : '';
      const quote = src.quote ? `<p class="source-quote">${escapeHtml(src.quote)}</p>` : '';
      const link = src.url
        ? `<a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer" class="source-url-link">${escapeHtml(src.url)} ↗</a>`
        : '';
      return `<article class="source-citation-card">${badge}${quote}${link}</article>`;
    })
    .join('')}</div>`;
}

async function openSongSourcesModal(songId) {
  if (!sourcesDialog || !sourcesDialogBody || !songId || !catalogSongs[songId]) return;
  const song = catalogSongs[songId];
  const credits = getSongChoreographerCredits(song);
  if (sourcesDialogTitle) sourcesDialogTitle.textContent = `${song.artist} — ${song.title}`;
  if (sourcesDialogSubtitle) sourcesDialogSubtitle.textContent = 'Choreographer roles & verified primary source citations';

  const creditsStrip =
    credits.length > 0
      ? `<div class="sources-credits-strip">${credits
          .map(
            (cr) =>
              `<span class="source-credit-pill">${escapeHtml(cr.name)} <span style="opacity:0.75; font-weight:600;">· ${escapeHtml(cr.role || 'Choreographer')}</span></span>`
          )
          .join('')}</div>`
      : '';

  sourcesDialogBody.innerHTML = `${creditsStrip}<p style="font-size:12.5px; color:var(--text-secondary);">Loading primary sources…</p>`;
  sourcesDialog.showModal();

  const data = await loadSourcesOnce();
  const list = (data && data.songs && data.songs[songId]) || [];
  sourcesDialogBody.innerHTML = `${creditsStrip}${renderSourcesListHtml(list)}`;
}

async function openChoreographerSourcesModal(choreoId) {
  if (!sourcesDialog || !sourcesDialogBody || !choreoId) return;
  const ch = choreographerById[choreoId];
  if (!ch) return;
  if (sourcesDialogTitle) sourcesDialogTitle.textContent = `${ch.name}${ch.korean_name ? ` (${ch.korean_name})` : ''}`;
  if (sourcesDialogSubtitle) sourcesDialogSubtitle.textContent = 'Verified primary source citations';
  sourcesDialogBody.innerHTML = '<p style="font-size:12.5px; color:var(--text-secondary);">Loading primary sources…</p>';
  sourcesDialog.showModal();

  const data = await loadSourcesOnce();
  const list = (data && data.choreographers && data.choreographers[choreoId]) || [];
  sourcesDialogBody.innerHTML = renderSourcesListHtml(list);
}

// ============================================================
// Homepage Facets (Agency / Year), Choreographer Dossiers,
// Responsive Data Table & Non-Video Trivia Section
// ============================================================
function populateHomeFacetDropdowns() {
  const homeSongs = getHomepageSongs();
  if (homeArtistFilterSelect) {
    const sortedArtists = getHomepageArtists()
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    homeArtistFilterSelect.innerHTML =
      '<option value="">All Artists</option>' +
      sortedArtists
        .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (${a.song_count})</option>`)
        .join('');
    homeArtistFilterSelect.value = homeArtistFilter || '';
  }

  if (homeChoreoFilterSelect) {
    const sortedChoreos = catalogChoreographers
      .filter((ch) => (ch.video_works || []).length > 0)
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    homeChoreoFilterSelect.innerHTML =
      '<option value="">All Choreographers</option>' +
      sortedChoreos
        .map((ch) => `<option value="${escapeHtml(ch.id)}">${escapeHtml(ch.name)} (${ch.video_works.length})</option>`)
        .join('');
    homeChoreoFilterSelect.value = homeChoreoFilter || '';
  }

  if (homeAgencyFilterEl) {
    const agencyCounts = new Map();
    homeSongs.forEach((s) => {
      const ag = (s.agency || '').trim();
      if (ag) agencyCounts.set(ag, (agencyCounts.get(ag) || 0) + 1);
    });
    const sortedAgencies = Array.from(agencyCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    homeAgencyFilterEl.innerHTML =
      '<option value="">All Agencies</option>' +
      sortedAgencies.map(([ag, cnt]) => `<option value="${escapeHtml(ag)}">${escapeHtml(ag)} (${cnt})</option>`).join('');
    homeAgencyFilterEl.value = homeAgencyFilter;
  }

  if (homeYearFilterEl) {
    const yearCounts = new Map();
    homeSongs.forEach((s) => {
      if (s.year) yearCounts.set(String(s.year), (yearCounts.get(String(s.year)) || 0) + 1);
    });
    const sortedYears = Array.from(yearCounts.entries()).sort((a, b) => Number(b[0]) - Number(a[0]));
    homeYearFilterEl.innerHTML =
      '<option value="">All Years</option>' +
      sortedYears.map(([yr, cnt]) => `<option value="${escapeHtml(yr)}">${escapeHtml(yr)} (${cnt})</option>`).join('');
    homeYearFilterEl.value = homeYearFilter;
  }
}

function setHomeDisplayMode(mode) {
  homeDisplayMode = mode === 'table' ? 'table' : 'cards';
  try {
    localStorage.setItem(HOME_VIEW_MODE_STORAGE_KEY, homeDisplayMode);
  } catch (e) {}
  updateHomeViewModeButtons();
  renderHomeView();
}

function updateHomeViewModeButtons() {
  const isTable = homeDisplayMode === 'table';
  if (homeViewCardsBtn) {
    homeViewCardsBtn.classList.toggle('active', !isTable);
    homeViewCardsBtn.setAttribute('aria-pressed', String(!isTable));
  }
  if (homeViewTableBtn) {
    homeViewTableBtn.classList.toggle('active', isTable);
    homeViewTableBtn.setAttribute('aria-pressed', String(isTable));
  }
}

function selectArtistOnHome(artistId, updateHistory = true) {
  homeArtistFilter = artistId || null;
  homeChoreoFilter = null;
  homeSearchQuery = '';
  homeActiveTab = 'discover';
  homeVisibleLimit = 48;
  if (homeSearchInput) homeSearchInput.value = '';
  if (homeSearchClear) homeSearchClear.classList.add('hidden');
  updateHomeTabButtons();
  showHomeView(false);
  if (updateHistory && homeArtistFilter) {
    navigateHistoryUrl(buildArtistRouteUrl(homeArtistFilter));
  }
  updateDocumentTitle();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectChoreographerOnHome(choreoId, updateHistory = true) {
  homeChoreoFilter = choreoId || null;
  homeArtistFilter = null;
  homeSearchQuery = '';
  homeActiveTab = 'discover';
  homeVisibleLimit = 48;
  if (homeSearchInput) homeSearchInput.value = '';
  if (homeSearchClear) homeSearchClear.classList.add('hidden');
  updateHomeTabButtons();
  showHomeView(false);
  if (updateHistory && homeChoreoFilter) {
    navigateHistoryUrl(buildChoreoRouteUrl(homeChoreoFilter));
  }
  updateDocumentTitle();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openChoreographerOrSearch(choreoId, choreoName) {
  const byId = choreoId && choreographerById[choreoId] ? choreographerById[choreoId] : null;
  const byName = !byId && choreoName ? choreographerByName[choreoName.trim().toLowerCase()] : null;
  const match = byId || byName;
  if (match) {
    selectChoreographerOnHome(match.id, true);
    return;
  }
  homeActiveTab = 'discover';
  homeArtistFilter = null;
  homeChoreoFilter = null;
  homeSearchQuery = choreoName || '';
  homeVisibleLimit = 48;
  if (homeSearchInput) homeSearchInput.value = homeSearchQuery;
  if (homeSearchClear) homeSearchClear.classList.toggle('hidden', !homeSearchQuery);
  updateHomeTabButtons();
  showHomeView(true);
}

function renderHomeChoreosGrid() {
  if (!homeChoreosGrid) return;
  homeChoreosGrid.innerHTML = '';
  const topChoreos = catalogChoreographers
    .filter((ch) => (ch.video_works || []).length > 0)
    .slice()
    .sort((a, b) => (Boolean(b.image) - Boolean(a.image)) || (b.video_works.length - a.video_works.length) || ((b.total_credits || 0) - (a.total_credits || 0)))
    .slice(0, 36);

  topChoreos.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'home-artist-card';
    const imgHtml = ch.image
      ? `<img src="${escapeHtml(ch.image)}" class="home-artist-photo" alt="${escapeHtml(ch.name)}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="home-artist-mono" style="display:none;">${escapeHtml((ch.name || 'CH').slice(0, 2).toUpperCase())}</div>`
      : `<div class="home-artist-mono">${escapeHtml((ch.name || 'CH').slice(0, 2).toUpperCase())}</div>`;
    const vidCnt = (ch.video_works || []).length;
    btn.innerHTML = `
      ${imgHtml}
      <div class="home-artist-info">
        <div class="home-artist-name">${escapeHtml(ch.name)}</div>
        <div class="home-artist-meta">${vidCnt} ${vidCnt === 1 ? 'dance' : 'dances'}${ch.korean_name ? ` · ${escapeHtml(ch.korean_name)}` : (ch.country ? ` · ${escapeHtml(ch.country)}` : '')}</div>
      </div>
    `;
    btn.addEventListener('click', () => selectChoreographerOnHome(ch.id, true));
    homeChoreosGrid.appendChild(btn);
  });
}

// ============================================================
// Horizontal Homepage Carousels (Prev/Next Controls + Scroll Sync)
// ============================================================
const CAROUSEL_IDS = ['homeTrendingGrid', 'homeArtistsGrid', 'homeChoreosGrid', 'homeRecentGrid', 'homeAllTimeGrid'];

function syncCarouselButtons(trackId) {
  const track = document.getElementById(trackId);
  if (!track) return;
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
  const atStart = track.scrollLeft <= 4;
  const atEnd = maxScroll <= 4 || track.scrollLeft >= maxScroll - 4;
  const prevBtns = document.querySelectorAll(`[data-carousel-target="${trackId}"][data-carousel-dir="-1"]`);
  const nextBtns = document.querySelectorAll(`[data-carousel-target="${trackId}"][data-carousel-dir="1"]`);

  prevBtns.forEach((btn) => {
    const wasFocused = document.activeElement === btn;
    btn.disabled = atStart;
    if (atStart && wasFocused && nextBtns[0] && !nextBtns[0].disabled) {
      nextBtns[0].focus();
    }
  });
  nextBtns.forEach((btn) => {
    const wasFocused = document.activeElement === btn;
    btn.disabled = atEnd;
    if (atEnd && wasFocused && prevBtns[0] && !prevBtns[0].disabled) {
      prevBtns[0].focus();
    }
  });
}

function syncAllHomeCarousels() {
  CAROUSEL_IDS.forEach((id) => syncCarouselButtons(id));
}

function initHomeCarousels() {
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('[data-carousel-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.carouselTarget;
      const dir = parseInt(btn.dataset.carouselDir || '1', 10);
      const track = targetId ? document.getElementById(targetId) : null;
      if (!track) return;
      const stepPx = Math.max(260, Math.floor(track.clientWidth * 0.82));
      track.scrollBy({ left: dir * stepPx, behavior: prefersReduced ? 'auto' : 'smooth' });
    });
  });

  const supportsScrollEnd = 'onscrollend' in window;
  CAROUSEL_IDS.forEach((id) => {
    const track = document.getElementById(id);
    if (!track) return;
    if (supportsScrollEnd) {
      track.addEventListener('scrollend', () => syncCarouselButtons(id), { passive: true });
    } else {
      let t = null;
      track.addEventListener(
        'scroll',
        () => {
          if (t) clearTimeout(t);
          t = setTimeout(() => syncCarouselButtons(id), 120);
        },
        { passive: true }
      );
    }
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncCarouselButtons(id));
      ro.observe(track);
    }
  });
}

function formatActiveYearsDisplay(rawYears) {
  const s = String(rawYears || '').trim();
  if (!s) return '';
  const curYear = String(new Date().getFullYear());
  const m = s.match(/^(\d{4})\s*[–-]\s*(\d{4})$/);
  if (m) {
    if (m[2] === curYear) return `${m[1]}–`;
    if (m[1] === m[2]) return m[1];
  }
  return s;
}

function renderHomeDossierBar() {
  if (!homeActiveArtistBar) return;

  if (homeChoreoFilter && choreographerById[homeChoreoFilter]) {
    const ch = choreographerById[homeChoreoFilter];
    homeActiveArtistBar.classList.remove('hidden');
    homeActiveArtistBar.classList.add('is-dossier');

    const initials = (ch.name || 'CH').slice(0, 2).toUpperCase();
    const avatarHtml = ch.image
      ? `<img src="${escapeHtml(ch.image)}" class="dossier-avatar" alt="${escapeHtml(ch.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><div class="dossier-avatar-mono" style="display:none;">${escapeHtml(initials)}</div>`
      : `<div class="dossier-avatar-mono">${escapeHtml(initials)}</div>`;

    const socials = ch.socials || {};
    const socialBtns = [];
    if (socials.instagram) {
      socialBtns.push(`<a href="${escapeHtml(socials.instagram)}" target="_blank" rel="noopener noreferrer" class="dossier-social-link">Instagram ↗</a>`);
    }
    if (socials.youtube) {
      socialBtns.push(`<a href="${escapeHtml(socials.youtube)}" target="_blank" rel="noopener noreferrer" class="dossier-social-link">YouTube ↗</a>`);
    }

    const facts = [];
    if (ch.country) facts.push(`<span class="dossier-fact-pill">${kcIcon('globe', 'kc-icon-sm')} ${escapeHtml(ch.country)}</span>`);
    const activeYearsStr = formatActiveYearsDisplay(ch.active_years);
    if (activeYearsStr) facts.push(`<span class="dossier-fact-pill">${kcIcon('calendar', 'kc-icon-sm')} Active ${escapeHtml(activeYearsStr)}</span>`);
    if (ch.birth_date) facts.push(`<span class="dossier-fact-pill">Born ${escapeHtml(ch.birth_date)}</span>`);
    facts.push(`<span class="dossier-fact-pill">${kcIcon('film', 'kc-icon-sm')} ${(ch.video_works || []).length} playable · ${ch.total_credits || 0} total credits</span>`);

    const crewsRow =
      Array.isArray(ch.crews) && ch.crews.length > 0
        ? `<div class="dossier-facts-row"><span class="dossier-row-label">Crews:</span>${ch.crews.map((c) => `<span class="dossier-fact-pill">${escapeHtml(c)}</span>`).join('')}</div>`
        : '';

    const awardsRow =
      Array.isArray(ch.awards) && ch.awards.length > 0
        ? `<div class="dossier-facts-row"><span class="dossier-row-label">Awards:</span>${ch.awards.map((a) => `<span class="dossier-fact-pill is-award">${kcIcon('award', 'kc-icon-sm')} ${escapeHtml(a)}</span>`).join('')}</div>`
        : '';

    const collabs = Array.isArray(ch.top_collaborators) ? ch.top_collaborators.slice(0, 8) : [];
    const collabsRow =
      collabs.length > 0
        ? `<div class="dossier-facts-row"><span class="dossier-row-label">Frequent Collaborators:</span>${collabs
            .map(
              (co) =>
                `<button type="button" class="dossier-collab-chip" data-collab-id="${escapeHtml(co.id || '')}" data-collab-name="${escapeHtml(co.name)}">${escapeHtml(co.name)} (${co.count})</button>`
            )
            .join('')}</div>`
        : '';

    const aliasesHtml =
      Array.isArray(ch.aliases) && ch.aliases.length > 0
        ? `<div class="dossier-aliases">Also credited as: ${escapeHtml(ch.aliases.join(', '))}</div>`
        : '';

    homeActiveArtistBar.innerHTML = `
      <div class="dossier-top">
        <div class="dossier-identity">
          ${avatarHtml}
          <div class="dossier-heading-wrap">
            <div class="dossier-name-row">
              <span class="dossier-name">${escapeHtml(ch.name)}</span>
              ${ch.korean_name ? `<span class="dossier-korean">${escapeHtml(ch.korean_name)}</span>` : ''}
            </div>
            ${aliasesHtml}
          </div>
        </div>
        <div class="dossier-actions">
          ${socialBtns.join('')}
          ${ch.has_sources ? `<button type="button" id="dossierSourcesBtn" class="header-sources-btn">${kcIcon('book', 'kc-icon-sm')} Sources</button>` : ''}
          <button type="button" id="clearArtistFilterBtn" class="home-see-all-btn">Close Choreographer Page ✕</button>
        </div>
      </div>
      <div class="dossier-meta-rows">
        <div class="dossier-facts-row">${facts.join('')}</div>
        ${crewsRow}
        ${awardsRow}
        ${collabsRow}
      </div>
    `;

    const clearBtn = document.getElementById('clearArtistFilterBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        homeChoreoFilter = null;
        navigateHistoryUrl(homeArtistFilter ? buildArtistRouteUrl(homeArtistFilter) : buildHomeRouteUrl());
        renderHomeView();
      });
    }
    const srcBtn = document.getElementById('dossierSourcesBtn');
    if (srcBtn) {
      srcBtn.addEventListener('click', () => openChoreographerSourcesModal(ch.id));
    }
    homeActiveArtistBar.querySelectorAll('.dossier-collab-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        openChoreographerOrSearch(btn.dataset.collabId, btn.dataset.collabName);
      });
    });
    return;
  }

  if (homeArtistFilter) {
    const aObj = catalogArtists.find((a) => a.id === homeArtistFilter);
    const initials = ((aObj && aObj.name) || homeArtistFilter || 'KP').slice(0, 2).toUpperCase();
    const imgHtml =
      aObj && aObj.image
        ? `<img src="${escapeHtml(aObj.image)}" style="width:36px; height:36px; border-radius:50%; object-fit:cover;" alt="" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" /><span class="ac-avatar-fallback" style="display:none; width:36px; height:36px;">${escapeHtml(initials)}</span>`
        : `<span class="ac-avatar-fallback" style="width:36px; height:36px;">${escapeHtml(initials)}</span>`;
    homeActiveArtistBar.classList.remove('hidden');
    homeActiveArtistBar.classList.remove('is-dossier');
    homeActiveArtistBar.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px;">
        ${imgHtml}
        <div>
          <div style="font-weight:800; color:var(--text-primary);">${escapeHtml((aObj && aObj.name) || homeArtistFilter)}${aObj && aObj.korean_name ? ` <span style="color:var(--text-secondary); font-weight:600;">· ${escapeHtml(aObj.korean_name)}</span>` : ''}</div>
          ${aObj && aObj.agency ? `<div style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(aObj.agency)}</div>` : ''}
        </div>
      </div>
      <button type="button" id="clearArtistFilterBtn" class="home-see-all-btn">Close Artist Page ✕</button>
    `;
    const clearBtn = document.getElementById('clearArtistFilterBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        homeArtistFilter = null;
        navigateHistoryUrl(homeChoreoFilter ? buildChoreoRouteUrl(homeChoreoFilter) : buildHomeRouteUrl());
        renderHomeView();
      });
    }
    return;
  }

  homeActiveArtistBar.classList.add('hidden');
  homeActiveArtistBar.classList.remove('is-dossier');
  homeActiveArtistBar.innerHTML = '';
}

function renderHomeFilteredTable(list, activeChoreoId = null) {
  if (!homeFilteredTableWrap) return;
  if (!list || list.length === 0) {
    homeFilteredTableWrap.innerHTML = `<div style="padding:40px; text-align:center; color:var(--text-secondary);">No matching playable choreographies found. Try another search term or clear filters.</div>`;
    return;
  }

  const activeChObj = activeChoreoId ? choreographerById[activeChoreoId] : null;
  const activeNameLow = activeChObj && activeChObj.name ? activeChObj.name.toLowerCase() : '';

  const table = document.createElement('table');
  table.className = 'choreo-data-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th scope="col">Choreography</th>
        <th scope="col">Artist</th>
        <th scope="col">Year</th>
        <th scope="col">Agency</th>
        <th scope="col">BPM</th>
        <th scope="col">Choreographer(s)</th>
        <th scope="col">Actions</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector('tbody');

  list.forEach((song) => {
    const tr = document.createElement('tr');
    const thumbChain = getYoutubeThumbChain(song, 'picker');
    const thumbUrl = thumbChain[0] || '';
    const isFav = isSongFavorited(song.id);
    const rawCredits = getSongChoreographerCredits(song);
    const credits = activeChoreoId
      ? [...rawCredits].sort((a, b) => {
          const aMatch = a.id === activeChoreoId || (activeNameLow && a.name.toLowerCase() === activeNameLow);
          const bMatch = b.id === activeChoreoId || (activeNameLow && b.name.toLowerCase() === activeNameLow);
          return (bMatch ? 1 : 0) - (aMatch ? 1 : 0);
        })
      : rawCredits;
    const verCount = Array.isArray(song.dance_practice_versions) ? song.dance_practice_versions.length : 0;

    const choreoBtnsHtml =
      credits.length > 0
        ? credits
            .map((cr) => {
              const isActiveCh = Boolean(
                activeChoreoId && (cr.id === activeChoreoId || (activeNameLow && cr.name.toLowerCase() === activeNameLow))
              );
              const rTxt = cr.role && cr.role !== 'Choreographer' ? ` · ${cr.role}` : '';
              return `<button type="button" class="choreo-mini-tag is-choreo is-choreo-btn${isActiveCh ? ' is-active-choreo' : ''}" data-choreo-id="${escapeHtml(cr.id || '')}" data-choreo-name="${escapeHtml(cr.name)}" title="Open profile for ${escapeHtml(cr.name)}">${escapeHtml(cr.name)}${escapeHtml(rTxt)}</button>`;
            })
            .join('')
        : '<span style="color:var(--text-muted); font-size:11.5px;">—</span>';

    tr.innerHTML = `
      <th scope="row">
        <div class="table-song-cell">
          ${thumbUrl ? `<img class="table-song-thumb" src="${escapeHtml(thumbUrl)}" alt="" loading="lazy" />` : ''}
          <div>
            <button type="button" class="table-song-btn" data-open-song="${escapeHtml(song.id)}">${escapeHtml(song.title)}</button>
            ${verCount > 1 ? ` <span class="choreo-mini-tag" style="margin-left:4px;">${kcIcon('video', 'kc-icon-sm')} ${verCount}</span>` : ''}
          </div>
        </div>
      </th>
      <td><button type="button" class="table-artist-btn" data-open-artist="${escapeHtml(song.artist_id || '')}">${escapeHtml(song.artist)}</button></td>
      <td style="font-family:var(--font-mono); font-size:12px;">${song.year || '—'}</td>
      <td style="font-size:12px; color:var(--text-secondary);">${escapeHtml(song.agency || '—')}</td>
      <td style="font-family:var(--font-mono); font-size:12px;">${song.bpm ? `${Math.round(song.bpm)}` : '—'}</td>
      <td><div class="table-choreo-chips">${choreoBtnsHtml}</div></td>
      <td>
        <div class="table-actions-cell">
          <button type="button" class="card-fav-btn ${isFav ? 'is-favorited' : ''}" style="position:static; width:28px; height:28px;" data-song-id="${escapeHtml(song.id)}" title="${isFav ? 'Remove from Favorites' : 'Save to Favorites'}" aria-label="${isFav ? 'Remove from Favorites' : 'Save to Favorites'}" aria-pressed="${isFav}">${isFav ? '★' : '☆'}</button>
          <button type="button" class="table-play-btn" data-open-song="${escapeHtml(song.id)}">${kcIcon('play', 'kc-icon-sm')} Studio</button>
        </div>
      </td>
    `;

    applyThumbFallbackHandlers(tr.querySelector('.table-song-thumb'), thumbChain);
    tr.querySelectorAll('[data-open-song]').forEach((btn) => {
      btn.addEventListener('click', () => openSongInStudio(song.id));
    });
    const artBtn = tr.querySelector('[data-open-artist]');
    if (artBtn && song.artist_id) {
      artBtn.addEventListener('click', () => selectArtistOnHome(song.artist_id, true));
    }
    const favBtn = tr.querySelector('.card-fav-btn');
    if (favBtn) {
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(song.id);
      });
    }
    tr.querySelectorAll('.is-choreo-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openChoreographerOrSearch(btn.dataset.choreoId, btn.dataset.choreoName);
      });
    });
    tbody.appendChild(tr);
  });

  homeFilteredTableWrap.innerHTML = '';
  homeFilteredTableWrap.appendChild(table);
}

function renderHomeNonVideoSection() {
  if (!homeNonVideoSection || !homeNonVideoList) return;
  let items = [];
  let headingHtml = '';

  if (homeChoreoFilter && choreographerById[homeChoreoFilter]) {
    const ch = choreographerById[homeChoreoFilter];
    items = (ch.non_video_works || []).map((w) => ({
      title: w.title,
      meta: [w.artist, w.role && w.role !== 'Choreographer' ? w.role : ''].filter(Boolean).join(' · '),
      year: w.year
    }));
    headingHtml = `${kcIcon('list', 'kc-icon-md')} Additional Credited Works by ${escapeHtml(ch.name)} (No Dance Practice Video)`;
  } else if (homeArtistFilter) {
    const aObj = catalogArtists.find((a) => a.id === homeArtistFilter);
    if (aObj && Array.isArray(aObj.non_video_songs)) {
      items = aObj.non_video_songs.map((s) => ({
        title: s.title,
        meta:
          (s.choreographers && s.choreographers.length > 0 ? `Choreo: ${s.choreographers.join(', ')}` : s.album || 'Discography entry'),
        year: s.year
      }));
      headingHtml = `${kcIcon('list', 'kc-icon-md')} Other Credited Songs by ${escapeHtml(aObj.name)} (No Dance Practice Video)`;
    }
  }

  if (items.length === 0) {
    homeNonVideoSection.classList.add('hidden');
    homeNonVideoList.innerHTML = '';
    return;
  }

  homeNonVideoSection.classList.remove('hidden');
  if (homeNonVideoTitle) homeNonVideoTitle.innerHTML = headingHtml;
  if (homeNonVideoCount) homeNonVideoCount.textContent = `${items.length} archival entr${items.length === 1 ? 'y' : 'ies'} (reference only)`;

  homeNonVideoList.innerHTML = '';
  const frag = document.createDocumentFragment();
  items.forEach((it) => {
    const row = document.createElement('div');
    row.className = 'nonvideo-row';
    row.innerHTML = `
      <div class="nonvideo-main">
        <span class="nonvideo-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</span>
        <span class="nonvideo-meta" title="${escapeHtml(it.meta)}">${escapeHtml(it.meta)}</span>
      </div>
      <span class="nonvideo-year">${it.year || '—'}</span>
    `;
    frag.appendChild(row);
  });
  homeNonVideoList.appendChild(frag);
}

// ============================================================
// User Data Backup & Restore (Favorites, Folders, Notes, Recent & Fixes)
// ============================================================
function exportUserBackupJson() {
  const payload = {
    app: 'KChoreo',
    version: 1,
    exported_at: new Date().toISOString(),
    favorites: favoritesState,
    recent_song_ids: recentSongIds,
    track_fixes: savedTrackFixes,
    preferences: {
      mirror: isMirrored,
      lead_in: leadInEnabled,
      home_view_mode: homeDisplayMode,
      picker_song_sort: pickerSongSort
    }
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
  downloadBlob(blob, `kchoreo-backup-${dateStamp}.json`);
}

async function importUserBackupFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || (!parsed.favorites && !parsed.recent_song_ids && !parsed.track_fixes)) {
      window.alert('This file does not look like a valid KChoreo backup JSON.');
      return;
    }

    const favCount = Array.isArray(parsed.favorites && parsed.favorites.items) ? parsed.favorites.items.length : 0;
    const folderCount = Array.isArray(parsed.favorites && parsed.favorites.folders) ? parsed.favorites.folders.length : 0;
    const fixCount = parsed.track_fixes && typeof parsed.track_fixes === 'object' ? Object.keys(parsed.track_fixes).length : 0;

    const ok = await openConfirmDialog({
      title: 'Restore KChoreo Backup?',
      message: `This will restore ${favCount} favorite(s), ${folderCount} folder(s), and ${fixCount} custom track fix(es), replacing your current saved lists in this browser.`,
      confirmText: 'Restore Backup'
    });
    if (!ok) return;

    if (parsed.favorites && typeof parsed.favorites === 'object') {
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(parsed.favorites));
      } catch (e) {}
      loadFavorites();
    }
    if (Array.isArray(parsed.recent_song_ids)) {
      recentSongIds = parsed.recent_song_ids.filter((id) => typeof id === 'string' && Boolean(catalogSongs[id])).slice(0, MAX_RECENT_SONGS);
      saveRecentViewedState();
    }
    if (parsed.track_fixes && typeof parsed.track_fixes === 'object') {
      savedTrackFixes = parsed.track_fixes;
      saveSavedTrackFixes();
    }

    updateFavoriteBadges();
    renderRecentViewedBar();
    renderStudioLeftFavs();
    renderStudioInlineNotesPanel();
    if (currentSongId && rawCurrentSongData) {
      currentSongData = buildEffectiveSongData(currentSongId, rawCurrentSongData);
      setupSongData();
      renderFixWizard();
    }
    if (currentViewMode === 'home') renderHomeView();
  } catch (err) {
    console.error('Failed to import backup:', err);
    window.alert('Could not read backup file. Make sure it is valid JSON.');
  } finally {
    if (backupImportFileInput) backupImportFileInput.value = '';
  }
}

function initBackupControls() {
  [favExportBackupBtn, infoExportBackupBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => exportUserBackupJson());
  });
  [favImportBackupBtn, infoImportBackupBtn].forEach((btn) => {
    if (btn && backupImportFileInput) {
      btn.addEventListener('click', () => backupImportFileInput.click());
    }
  });
  if (backupImportFileInput) {
    backupImportFileInput.addEventListener('change', (e) => {
      const file = e.target && e.target.files && e.target.files[0];
      if (file) importUserBackupFile(file);
    });
  }
}

// Auto-start initialization
document.addEventListener('DOMContentLoaded', () => {
  initMirrorPreference();
  initLeadInPreference();
  loadCatalog();
  window.addEventListener('resize', () => {
    renderTimeline();
    renderSeekBarTicks();
  });
});
