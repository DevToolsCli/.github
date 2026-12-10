const CONFIG = {
  org: 'DevToolsCli',
  dataUrl: './repos.json',
};

const LANGUAGE_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#dea584',
  Shell: '#89e051',
  Bash: '#89e051',
  C: '#555555',
  'C++': '#f34b7d',
  'C#': '#178600',
  Java: '#b07219',
  Ruby: '#701516',
  PHP: '#4F5D95',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Dockerfile: '#384d54',
};

const THEME_KEY = 'devtoolscli_theme_v1';

const dom = {
  grid: document.getElementById('tools-grid'),
  emptyState: document.getElementById('empty-state'),
  notice: document.getElementById('notice'),
  cacheStatus: document.getElementById('cache-status'),
  refreshBtn: document.getElementById('refresh-btn'),
  themeToggle: document.getElementById('theme-toggle'),
  themeToggleLabel: document.getElementById('theme-toggle-label'),
  searchInput: document.getElementById('search-input'),
  languageFilter: document.getElementById('language-filter'),
  sortSelect: document.getElementById('sort-select'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),
  statTools: document.getElementById('stat-tools'),
  statLanguages: document.getElementById('stat-languages'),
  statStars: document.getElementById('stat-stars'),
};

const state = {
  repos: [],
  generatedAt: null,
  loaded: false,
  search: '',
  language: 'all',
  sort: 'pushed',
};

/* ============================================================================
 * Carga del catálogo estático generado por GitHub Actions (./repos.json)
 * ============================================================================ */

function sanitizeUrl(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeEntry(repo) {
  const homepage = sanitizeUrl(repo.homepage);
  const pagesUrl = sanitizeUrl(repo.pagesUrl) || homepage;

  return {
    id: repo.id,
    name: String(repo.name || ''),
    description: String(repo.description || '').trim(),
    htmlUrl: sanitizeUrl(repo.htmlUrl) || `https://github.com/${CONFIG.org}`,
    homepage,
    hasPages: Boolean(repo.hasPages),
    pagesUrl,
    language: repo.language || null,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    stars: Number(repo.stars) || 0,
    forks: Number(repo.forks) || 0,
    pushedAt: repo.pushedAt || null,
    license: repo.license || null,
  };
}

async function fetchCatalogJson({ forceRefresh = false } = {}) {
  const url = forceRefresh ? `${CONFIG.dataUrl}?t=${Date.now()}` : CONFIG.dataUrl;
  const response = await fetch(url, {
    cache: forceRefresh ? 'no-store' : 'no-cache',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`No se pudo cargar ${CONFIG.dataUrl} (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  const rawRepos = Array.isArray(payload) ? payload : payload?.repos;
  if (!Array.isArray(rawRepos)) {
    throw new Error('El formato de repos.json no es válido.');
  }

  return {
    generatedAt: typeof payload?.generatedAt === 'string' ? payload.generatedAt : null,
    repos: rawRepos.map(normalizeEntry),
  };
}

async function loadRepos({ forceRefresh = false } = {}) {
  setLoading(true);
  hideNotice();

  try {
    const { repos, generatedAt } = await fetchCatalogJson({ forceRefresh });
    state.repos = repos;
    state.generatedAt = generatedAt;
    state.loaded = true;

    hydrateAndRender();
  } catch (error) {
    state.repos = [];
    state.generatedAt = null;
    state.loaded = false;
    showNotice(error.message || 'Error al cargar el catálogo estático.', 'error');
    dom.grid.innerHTML = '';
    dom.emptyState.hidden = true;
    updateCatalogStatus();
  } finally {
    setLoading(false);
  }
}

/* ============================================================================
 * Renderizado y filtros
 * ============================================================================ */

function hydrateAndRender() {
  populateStats();
  populateLanguageFilter();
  renderCards();
  updateCatalogStatus();
}

function populateStats() {
  const totalTools = state.repos.length;
  const languages = new Set(state.repos.map((r) => r.language).filter(Boolean));
  const totalStars = state.repos.reduce((acc, r) => acc + r.stars, 0);

  dom.statTools.textContent = String(totalTools);
  dom.statLanguages.textContent = String(languages.size);
  dom.statStars.textContent = String(totalStars);
}

function populateLanguageFilter() {
  const previous = state.language;
  const languages = Array.from(
    new Set(state.repos.map((r) => r.language).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  dom.languageFilter.innerHTML = '<option value="all">Todos los lenguajes</option>';
  for (const lang of languages) {
    const option = document.createElement('option');
    option.value = lang;
    option.textContent = lang;
    dom.languageFilter.appendChild(option);
  }

  state.language = languages.includes(previous) ? previous : 'all';
  dom.languageFilter.value = state.language;
}

function getFilteredRepos() {
  const query = state.search.trim().toLowerCase();

  const filtered = state.repos.filter((repo) => {
    if (state.language !== 'all' && repo.language !== state.language) {
      return false;
    }

    if (!query) return true;

    const haystack = [
      repo.name,
      repo.description,
      repo.language || '',
      ...repo.topics,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  return filtered.sort((a, b) => {
    if (state.sort === 'stars') {
      return b.stars - a.stars || a.name.localeCompare(b.name);
    }
    if (state.sort === 'name') {
      return a.name.localeCompare(b.name);
    }
    const timeA = a.pushedAt ? Date.parse(a.pushedAt) : 0;
    const timeB = b.pushedAt ? Date.parse(b.pushedAt) : 0;
    return timeB - timeA;
  });
}

function renderCards() {
  const items = getFilteredRepos();
  dom.grid.innerHTML = '';

  if (items.length === 0) {
    dom.emptyState.hidden = false;
    return;
  }

  dom.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();

  for (const repo of items) {
    fragment.appendChild(createRepoCard(repo));
  }

  dom.grid.appendChild(fragment);
}

function createRepoCard(repo) {
  const card = document.createElement('article');
  card.className = 'card';

  // Header
  const header = document.createElement('div');
  header.className = 'card__header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'card__title-wrap';

  const prompt = document.createElement('span');
  prompt.className = 'card__prompt';
  prompt.textContent = '>_';
  prompt.setAttribute('aria-hidden', 'true');

  const title = document.createElement('h2');
  title.className = 'card__title';

  const pageUrl = repo.pagesUrl || repo.homepage;

  const titleLink = document.createElement('a');
  titleLink.href = pageUrl || repo.htmlUrl;
  titleLink.target = '_blank';
  titleLink.rel = 'noopener noreferrer';
  titleLink.textContent = repo.name;

  title.appendChild(titleLink);
  titleWrap.append(prompt, title);
  header.appendChild(titleWrap);

  // Description
  const desc = document.createElement('p');
  desc.className = 'card__desc';
  desc.textContent =
    repo.description || 'Herramienta de desarrollo de DevToolsCli.';

  card.append(header, desc);

  // Topics
  if (repo.topics.length > 0) {
    const topicsEl = document.createElement('div');
    topicsEl.className = 'card__topics';
    for (const topic of repo.topics.slice(0, 5)) {
      const chip = document.createElement('span');
      chip.className = 'topic';
      chip.textContent = `#${topic}`;
      topicsEl.appendChild(chip);
    }
    card.appendChild(topicsEl);
  }

  // Meta
  const meta = document.createElement('div');
  meta.className = 'card__meta';

  if (repo.language) {
    const langItem = document.createElement('span');
    langItem.className = 'meta-item';

    const dot = document.createElement('span');
    dot.className = 'lang-dot';
    dot.style.backgroundColor = LANGUAGE_COLORS[repo.language] || '#0f6cbd';

    const label = document.createElement('span');
    label.textContent = repo.language;

    langItem.append(dot, label);
    meta.appendChild(langItem);
  }

  const starsItem = document.createElement('span');
  starsItem.className = 'meta-item';
  starsItem.textContent = `★ ${repo.stars}`;
  meta.appendChild(starsItem);

  if (repo.pushedAt) {
    const updatedItem = document.createElement('span');
    updatedItem.className = 'meta-item';
    updatedItem.textContent = `Actualizado ${formatRelativeDate(repo.pushedAt)}`;
    meta.appendChild(updatedItem);
  }

  card.appendChild(meta);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'card__actions';

  if (pageUrl) {
    const docsLink = document.createElement('a');
    docsLink.href = pageUrl;
    docsLink.target = '_blank';
    docsLink.rel = 'noopener noreferrer';
    docsLink.className = 'btn btn--primary';
    docsLink.textContent = 'Documentación';
    actions.appendChild(docsLink);
  }

  const repoLink = document.createElement('a');
  repoLink.href = repo.htmlUrl;
  repoLink.target = '_blank';
  repoLink.rel = 'noopener noreferrer';
  repoLink.className = pageUrl ? 'btn btn--secondary' : 'btn btn--primary';
  repoLink.textContent = 'Repositorio';
  actions.appendChild(repoLink);

  card.appendChild(actions);

  return card;
}

/* ============================================================================
 * Estado visual del catálogo y utilidades de tiempo
 * ============================================================================ */

function updateCatalogStatus() {
  dom.cacheStatus.innerHTML = '';

  if (!state.loaded) {
    dom.cacheStatus.textContent = 'No se pudo cargar el catálogo.';
    return;
  }

  const badge = document.createElement('span');
  badge.className = 'cache-badge cache-badge--fresh';
  badge.textContent = 'Catálogo estático';

  const text = document.createElement('span');
  if (state.generatedAt) {
    const parsedDate = new Date(state.generatedAt);
    const relative = formatRelativeDate(state.generatedAt);
    text.textContent = `Sincronizado ${relative} · actualización automática 2 veces al día`;
    if (!Number.isNaN(parsedDate.getTime())) {
      text.title = parsedDate.toLocaleString('es', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    }
  } else {
    text.textContent = 'Cargado desde repos.json · actualización automática 2 veces al día';
  }

  dom.cacheStatus.append(badge, text);
}

function formatRelativeDate(isoString) {
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) return '';

  const diffSeconds = Math.round((timestamp - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

  if (absSeconds < 60) return rtf.format(diffSeconds, 'second');
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, 'minute');
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour');
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, 'day');
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, 'month');
  return rtf.format(Math.round(diffDays / 365), 'year');
}

function setLoading(isLoading) {
  dom.refreshBtn.disabled = isLoading;
  dom.refreshBtn.classList.toggle('is-loading', isLoading);
  if (isLoading) {
    dom.cacheStatus.textContent = 'Cargando catálogo...';
  }
}

function showNotice(message, type = 'warning') {
  dom.notice.textContent = message;
  dom.notice.className = `notice${type === 'error' ? ' notice--error' : ''}`;
  dom.notice.hidden = false;
}

function hideNotice() {
  dom.notice.hidden = true;
  dom.notice.textContent = '';
}

/* ============================================================================
 * Tema claro / oscuro (Fluent)
 * ============================================================================ */

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  if (dom.themeToggleLabel) {
    dom.themeToggleLabel.textContent = isDark ? 'Tema claro' : 'Tema oscuro';
  }
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  applyTheme(saved === 'dark' ? 'dark' : 'light');
}

dom.themeToggle?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Ignorar si localStorage no está disponible
  }
});

/* ============================================================================
 * Eventos e inicialización
 * ============================================================================ */

dom.searchInput.addEventListener('input', (event) => {
  state.search = event.target.value;
  renderCards();
});

dom.languageFilter.addEventListener('change', (event) => {
  state.language = event.target.value;
  renderCards();
});

dom.sortSelect.addEventListener('change', (event) => {
  state.sort = event.target.value;
  renderCards();
});

dom.refreshBtn.addEventListener('click', () => {
  loadRepos({ forceRefresh: true });
});

dom.clearFiltersBtn.addEventListener('click', () => {
  state.search = '';
  state.language = 'all';
  dom.searchInput.value = '';
  dom.languageFilter.value = 'all';
  renderCards();
});

setInterval(() => {
  if (state.loaded && state.generatedAt) {
    updateCatalogStatus();
  }
}, 60_000);

initTheme();
loadRepos();
