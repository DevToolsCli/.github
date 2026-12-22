const CONFIG = {
  org: 'DevToolsCli',
  dataUrl: './repos.json',
};

const DEFAULT_CATEGORY = {
  id: 'other',
  label: 'Otras herramientas',
  description: 'Utilidades adicionales de la organización DevToolsCli.',
  order: 99,
};

const TYPE_LABELS = {
  'vite-plugin': 'Plugin Vite',
  cli: 'CLI',
  'vscode-extension': 'VS Code',
  plugin: 'Plugin',
  extension: 'Extensión',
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
  sections: document.getElementById('tools-sections'),
  categoryTabs: document.getElementById('category-tabs'),
  emptyState: document.getElementById('empty-state'),
  notice: document.getElementById('notice'),
  cacheStatus: document.getElementById('cache-status'),
  refreshBtn: document.getElementById('refresh-btn'),
  themeToggle: document.getElementById('theme-toggle'),
  themeToggleLabel: document.getElementById('theme-toggle-label'),
  searchInput: document.getElementById('search-input'),
  sortSelect: document.getElementById('sort-select'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),
  statTools: document.getElementById('stat-tools'),
  statCategories: document.getElementById('stat-categories'),
  statStars: document.getElementById('stat-stars'),
};

const state = {
  repos: [],
  categories: [],
  generatedAt: null,
  loaded: false,
  search: '',
  category: 'all',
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

function normalizeCategory(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CATEGORY };
  }

  const id = String(raw.id || '').trim() || DEFAULT_CATEGORY.id;
  const label = String(raw.label || '').trim() || DEFAULT_CATEGORY.label;
  const description = String(raw.description || '').trim();
  const parsedOrder = Number(raw.order);
  const order = Number.isFinite(parsedOrder) ? parsedOrder : DEFAULT_CATEGORY.order;

  return { id, label, description, order };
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
    category: normalizeCategory(repo.category),
    types: Array.isArray(repo.types)
      ? repo.types.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean)
      : [],
    stars: Number(repo.stars) || 0,
    forks: Number(repo.forks) || 0,
    pushedAt: repo.pushedAt || null,
    license: repo.license || null,
  };
}

function deriveCategories(repos, rawCategories) {
  const map = new Map();

  if (Array.isArray(rawCategories)) {
    for (const item of rawCategories) {
      const normalized = normalizeCategory(item);
      map.set(normalized.id, { ...normalized, count: 0 });
    }
  }

  for (const repo of repos) {
    const cat = repo.category || DEFAULT_CATEGORY;
    const existing = map.get(cat.id);
    if (!existing) {
      map.set(cat.id, { ...cat, count: 1 });
    } else {
      existing.count += 1;
      if (cat.order < existing.order) existing.order = cat.order;
      if (!existing.description && cat.description) existing.description = cat.description;
    }
  }

  return Array.from(map.values())
    .filter((cat) => cat.count > 0)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'es'));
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

  const repos = rawRepos.map(normalizeEntry);
  const categories = deriveCategories(repos, payload?.categories);

  return {
    generatedAt: typeof payload?.generatedAt === 'string' ? payload.generatedAt : null,
    repos,
    categories,
  };
}

async function loadRepos({ forceRefresh = false } = {}) {
  setLoading(true);
  hideNotice();

  try {
    const { repos, categories, generatedAt } = await fetchCatalogJson({ forceRefresh });
    state.repos = repos;
    state.categories = categories;
    state.generatedAt = generatedAt;
    state.loaded = true;

    const validCategoryIds = new Set(categories.map((c) => c.id));
    if (state.category !== 'all' && !validCategoryIds.has(state.category)) {
      state.category = 'all';
    }

    hydrateAndRender();
  } catch (error) {
    state.repos = [];
    state.categories = [];
    state.generatedAt = null;
    state.loaded = false;
    showNotice(error.message || 'Error al cargar el catálogo estático.', 'error');
    dom.sections.innerHTML = '';
    dom.categoryTabs.innerHTML = '';
    dom.emptyState.hidden = true;
    updateCatalogStatus();
  } finally {
    setLoading(false);
  }
}

/* ============================================================================
 * Renderizado, categorías y filtros
 * ============================================================================ */

function hydrateAndRender() {
  populateStats();
  renderCategoryTabs();
  renderSections();
  updateCatalogStatus();
}

function populateStats() {
  const totalTools = state.repos.length;
  const totalCategories = state.categories.length;
  const totalStars = state.repos.reduce((acc, r) => acc + r.stars, 0);

  dom.statTools.textContent = String(totalTools);
  dom.statCategories.textContent = String(totalCategories);
  dom.statStars.textContent = String(totalStars);
}

function matchesSearch(repo, query) {
  if (!query) return true;

  const typeLabels = repo.types.map((t) => TYPE_LABELS[t] || t);
  const haystack = [
    repo.name,
    repo.description,
    repo.language || '',
    repo.category?.label || '',
    repo.category?.description || '',
    ...repo.types,
    ...typeLabels,
    ...repo.topics,
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

function sortRepos(items) {
  return [...items].sort((a, b) => {
    if (state.sort === 'stars') {
      return b.stars - a.stars || a.name.localeCompare(b.name);
    }
    if (state.sort === 'name') {
      return a.name.localeCompare(b.name);
    }
    const timeA = a.pushedAt ? Date.parse(a.pushedAt) : 0;
    const timeB = b.pushedAt ? Date.parse(b.pushedAt) : 0;
    return timeB - timeA || a.name.localeCompare(b.name);
  });
}

function renderCategoryTabs() {
  dom.categoryTabs.innerHTML = '';
  if (state.categories.length === 0) return;

  const query = state.search.trim().toLowerCase();
  const matchingRepos = state.repos.filter((repo) => matchesSearch(repo, query));

  const fragment = document.createDocumentFragment();
  fragment.appendChild(createCategoryTab('all', 'Todas', matchingRepos.length));

  for (const cat of state.categories) {
    const count = matchingRepos.filter((r) => r.category.id === cat.id).length;
    fragment.appendChild(createCategoryTab(cat.id, cat.label, count));
  }

  dom.categoryTabs.appendChild(fragment);
}

function createCategoryTab(id, label, count) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `pivot-tab${state.category === id ? ' is-active' : ''}`;
  btn.dataset.category = id;
  btn.setAttribute('aria-pressed', state.category === id ? 'true' : 'false');

  const labelSpan = document.createElement('span');
  labelSpan.textContent = label;

  const countSpan = document.createElement('span');
  countSpan.className = 'pivot-tab__count';
  countSpan.textContent = String(count);

  btn.append(labelSpan, countSpan);

  btn.addEventListener('click', () => {
    state.category = id;
    syncCategoryUrlParam(id);
    renderCategoryTabs();
    renderSections();
  });

  return btn;
}

function syncCategoryUrlParam(categoryId) {
  try {
    const url = new URL(window.location.href);
    if (categoryId === 'all') {
      url.searchParams.delete('category');
    } else {
      url.searchParams.set('category', categoryId);
    }
    window.history.replaceState({}, '', url);
  } catch {
    // Ignorar si history API no está disponible
  }
}

function renderSections() {
  const query = state.search.trim().toLowerCase();
  const matching = state.repos.filter((repo) => {
    if (state.category !== 'all' && repo.category.id !== state.category) {
      return false;
    }
    return matchesSearch(repo, query);
  });

  dom.sections.innerHTML = '';

  if (matching.length === 0) {
    dom.emptyState.hidden = false;
    return;
  }

  dom.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();

  for (const category of state.categories) {
    if (state.category !== 'all' && category.id !== state.category) {
      continue;
    }

    const groupItems = sortRepos(
      matching.filter((repo) => repo.category.id === category.id)
    );
    if (groupItems.length === 0) continue;

    const section = document.createElement('section');
    section.className = 'category-section';
    section.setAttribute('aria-labelledby', `cat-heading-${category.id}`);

    const header = document.createElement('div');
    header.className = 'category-header';

    const headerTop = document.createElement('div');
    headerTop.className = 'category-header__top';

    const heading = document.createElement('h2');
    heading.className = 'category-header__title';
    heading.id = `cat-heading-${category.id}`;
    heading.textContent = category.label;

    const countBadge = document.createElement('span');
    countBadge.className = 'category-header__count';
    countBadge.textContent =
      groupItems.length === 1 ? '1 herramienta' : `${groupItems.length} herramientas`;

    headerTop.append(heading, countBadge);
    header.appendChild(headerTop);

    if (category.description) {
      const desc = document.createElement('p');
      desc.className = 'category-header__desc';
      desc.textContent = category.description;
      header.appendChild(desc);
    }

    const grid = document.createElement('div');
    grid.className = 'grid';

    for (const repo of groupItems) {
      grid.appendChild(createRepoCard(repo));
    }

    section.append(header, grid);
    fragment.appendChild(section);
  }

  dom.sections.appendChild(fragment);
}

function getPromptGlyph(repo) {
  const types = repo.types || [];
  if (types.includes('cli')) return '>_';
  if (types.includes('vite-plugin') || types.includes('plugin')) return '{}';
  if (types.includes('vscode-extension') || types.includes('extension')) return '◫';
  return '>_';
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
  prompt.textContent = getPromptGlyph(repo);
  prompt.setAttribute('aria-hidden', 'true');

  const title = document.createElement('h3');
  title.className = 'card__title';

  const pageUrl = repo.pagesUrl || repo.homepage;

  const titleLink = document.createElement('a');
  titleLink.href = pageUrl || repo.htmlUrl;
  if (!pageUrl) {
    titleLink.target = '_blank';
    titleLink.rel = 'noopener noreferrer';
  }
  titleLink.textContent = repo.name;

  title.appendChild(titleLink);
  titleWrap.append(prompt, title);
  header.appendChild(titleWrap);

  // Type badges
  if (repo.types.length > 0) {
    const typesWrap = document.createElement('div');
    typesWrap.className = 'card__types';
    for (const type of repo.types) {
      const badge = document.createElement('span');
      badge.className = `type-badge type-badge--${type}`;
      badge.textContent = TYPE_LABELS[type] || type;
      typesWrap.appendChild(badge);
    }
    card.append(header, typesWrap);
  } else {
    card.appendChild(header);
  }

  // Description
  const desc = document.createElement('p');
  desc.className = 'card__desc';
  desc.textContent =
    repo.description || 'Herramienta de desarrollo de DevToolsCli.';
  card.appendChild(desc);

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

function initCategoryFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('category');
    if (cat) {
      state.category = cat.trim();
    }
  } catch {
    // Ignorar
  }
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
  renderCategoryTabs();
  renderSections();
});

dom.sortSelect.addEventListener('change', (event) => {
  state.sort = event.target.value;
  renderSections();
});

dom.refreshBtn.addEventListener('click', () => {
  loadRepos({ forceRefresh: true });
});

dom.clearFiltersBtn.addEventListener('click', () => {
  state.search = '';
  state.category = 'all';
  dom.searchInput.value = '';
  syncCategoryUrlParam('all');
  renderCategoryTabs();
  renderSections();
});

setInterval(() => {
  if (state.loaded && state.generatedAt) {
    updateCatalogStatus();
  }
}, 60_000);

initTheme();
initCategoryFromUrl();
loadRepos();
