const CONFIG = {
  org: 'DevToolsCli',
  excludedRepos: new Set(['.github']),
  includeArchived: false,
  includeForks: false,
  cacheKey: 'devtoolscli_org_repos_cache_v2',
  // Tiempo de expiración del caché en localStorage (15 minutos)
  cacheTtlMs: 15 * 60 * 1000,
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
  source: null, // 'cache' | 'network' | 'stale-cache'
  cachedAt: null,
  expiresAt: null,
  search: '',
  language: 'all',
  sort: 'pushed',
};

/* ============================================================================
 * Caché en localStorage con expiración (TTL, similar a una cookie con Max-Age)
 * ============================================================================ */

function readCache() {
  try {
    const raw = localStorage.getItem(CONFIG.cacheKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.data) ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.cachedAt !== 'number'
    ) {
      localStorage.removeItem(CONFIG.cacheKey);
      return null;
    }

    return {
      ...parsed,
      expired: Date.now() >= parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

function writeCache(data) {
  const cachedAt = Date.now();
  const expiresAt = cachedAt + CONFIG.cacheTtlMs;

  try {
    localStorage.setItem(
      CONFIG.cacheKey,
      JSON.stringify({ data, cachedAt, expiresAt })
    );
  } catch {
    // Si localStorage está lleno o deshabilitado (modo privado estricto), continuamos sin error.
  }

  return { cachedAt, expiresAt };
}

/* ============================================================================
 * Consulta a la API pública de GitHub
 * ============================================================================ */

function getNextPageUrl(linkHeader) {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

function resolvePagesUrl(repo) {
  const homepage = sanitizeUrl(repo.homepage);
  if (homepage) return homepage;

  if (repo.has_pages) {
    const owner = (repo.owner?.login || CONFIG.org).toLowerCase();
    const repoName = String(repo.name || '').trim();
    if (!repoName) return null;

    if (repoName.toLowerCase() === `${owner}.github.io`) {
      return `https://${owner}.github.io/`;
    }
    return `https://${owner}.github.io/${encodeURIComponent(repoName)}/`;
  }

  return null;
}

function normalizeRepo(repo) {
  const homepage = sanitizeUrl(repo.homepage);
  const pagesUrl = resolvePagesUrl(repo);

  return {
    id: repo.id,
    name: repo.name,
    description: (repo.description || '').trim(),
    htmlUrl: repo.html_url,
    homepage,
    hasPages: Boolean(repo.has_pages),
    pagesUrl,
    private: Boolean(repo.private),
    language: repo.language || null,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    stars: Number(repo.stargazers_count) || 0,
    forks: Number(repo.forks_count) || 0,
    archived: Boolean(repo.archived),
    fork: Boolean(repo.fork),
    pushedAt: repo.pushed_at || repo.updated_at || null,
    license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION'
      ? repo.license.spdx_id
      : null,
  };
}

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

async function fetchOrgReposFromGitHub() {
  let url = `https://api.github.com/orgs/${encodeURIComponent(CONFIG.org)}/repos?per_page=100&sort=pushed`;
  const allRepos = [];

  while (url) {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });

    if (!response.ok) {
      const remaining = response.headers.get('X-RateLimit-Remaining');
      const resetEpoch = response.headers.get('X-RateLimit-Reset');

      if (response.status === 403 && remaining === '0') {
        const resetDate = resetEpoch ? new Date(Number(resetEpoch) * 1000) : null;
        const resetText = resetDate
          ? resetDate.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
          : 'unos minutos';
        throw new Error(`Se alcanzó el límite de consultas de la API de GitHub (se restablece a las ${resetText}).`);
      }

      throw new Error(`Error al consultar GitHub API (HTTP ${response.status}).`);
    }

    const page = await response.json();
    if (Array.isArray(page)) {
      allRepos.push(...page);
    }

    url = getNextPageUrl(response.headers.get('Link'));
  }

  return allRepos
    .map(normalizeRepo)
    .filter((repo) => {
      if (repo.private) return false;
      if (CONFIG.excludedRepos.has(repo.name)) return false;
      if (!CONFIG.includeArchived && repo.archived) return false;
      if (!CONFIG.includeForks && repo.fork) return false;
      return true;
    });
}

/* ============================================================================
 * Carga con estrategia Cache-First + Expiración TTL
 * ============================================================================ */

async function loadRepos({ forceRefresh = false } = {}) {
  const cached = readCache();

  // Si el caché existe y todavía NO ha expirado, lo reutilizamos sin hacer fetch
  if (!forceRefresh && cached && !cached.expired) {
    state.repos = cached.data;
    state.source = 'cache';
    state.cachedAt = cached.cachedAt;
    state.expiresAt = cached.expiresAt;

    hideNotice();
    hydrateAndRender();
    return;
  }

  setLoading(true);
  hideNotice();

  try {
    const freshRepos = await fetchOrgReposFromGitHub();
    const { cachedAt, expiresAt } = writeCache(freshRepos);

    state.repos = freshRepos;
    state.source = 'network';
    state.cachedAt = cachedAt;
    state.expiresAt = expiresAt;

    hydrateAndRender();
  } catch (error) {
    // Si falla la petición pero tenemos datos previos expirados en localStorage, los mostramos como respaldo
    if (cached && cached.data.length > 0) {
      state.repos = cached.data;
      state.source = 'stale-cache';
      state.cachedAt = cached.cachedAt;
      state.expiresAt = cached.expiresAt;

      showNotice(
        `${error.message} Mostrando la última copia guardada en caché local.`,
        'warning'
      );
      hydrateAndRender();
    } else {
      state.repos = [];
      state.source = null;
      showNotice(error.message, 'error');
      dom.grid.innerHTML = '';
      dom.emptyState.hidden = true;
      updateCacheStatus();
    }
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
  updateCacheStatus();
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
    repo.description || 'Herramienta de línea de comandos de DevToolsCli.';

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
 * Estado visual del caché y utilidades de tiempo
 * ============================================================================ */

function updateCacheStatus() {
  dom.cacheStatus.innerHTML = '';

  if (!state.source || !state.expiresAt) {
    dom.cacheStatus.textContent = 'Sin datos en caché.';
    return;
  }

  const badge = document.createElement('span');
  badge.className = 'cache-badge';

  const text = document.createElement('span');
  const remainingMs = state.expiresAt - Date.now();

  if (state.source === 'cache') {
    badge.classList.add('cache-badge--cached');
    badge.textContent = 'Caché local';
    text.textContent = remainingMs > 0
      ? `Datos en caché · expira en ${formatRemaining(remainingMs)}`
      : 'Caché expirada · se actualizará en la próxima carga';
  } else if (state.source === 'network') {
    badge.classList.add('cache-badge--fresh');
    badge.textContent = 'Sincronizado';
    text.textContent = remainingMs > 0
      ? `Actualizado desde GitHub · expira en ${formatRemaining(remainingMs)}`
      : 'Caché expirada · se actualizará en la próxima carga';
  } else {
    badge.classList.add('cache-badge--stale');
    badge.textContent = 'Copia local';
    text.textContent = `Respaldo previo (${formatRelativeDate(new Date(state.cachedAt).toISOString())})`;
  }

  dom.cacheStatus.append(badge, text);
}

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes >= 1) {
    return `${minutes} min ${seconds > 0 ? `${seconds} s` : ''}`.trim();
  }
  return `${seconds} s`;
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
    dom.cacheStatus.textContent = 'Consultando API de GitHub...';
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

// Actualiza el contador regresivo de expiración cada 30 segundos
setInterval(() => {
  if (state.expiresAt) {
    updateCacheStatus();
  }
}, 30_000);

initTheme();
loadRepos();
