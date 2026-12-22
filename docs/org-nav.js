(() => {
  const ORG_NAME = 'DevToolsCli';
  const CATALOG_URL = 'https://devtoolscli.github.io/.github/';
  const REPOS_JSON_URL = 'https://devtoolscli.github.io/.github/repos.json';
  const ORG_GITHUB_URL = 'https://github.com/DevToolsCli';

  const DEFAULT_CATEGORY = {
    id: 'other',
    label: 'Otras herramientas',
    order: 99,
  };

  const FALLBACK_TOOLS = [
    {
      name: 'vite-mock-api',
      description: 'Plugin de Vite para mocks OpenAPI 3.x con JWT, cookies HttpOnly y CRUD.',
      pagesUrl: 'https://devtoolscli.github.io/vite-mock-api/',
      htmlUrl: 'https://github.com/DevToolsCli/vite-mock-api',
      category: { id: 'plugins', label: 'Plugins de Vite', order: 1 },
    },
    {
      name: 'demo-api-vite',
      description: 'Plugin de Vite para conectar --mode demo a ApiHub wake-on-request.',
      pagesUrl: 'https://devtoolscli.github.io/demo-api-vite/',
      htmlUrl: 'https://github.com/DevToolsCli/demo-api-vite',
      category: { id: 'plugins', label: 'Plugins de Vite', order: 1 },
    },
    {
      name: 'viteWebLog',
      description: 'Reenvía logs y errores del navegador directo a la terminal de Vite.',
      pagesUrl: 'https://devtoolscli.github.io/viteWebLog/',
      htmlUrl: 'https://github.com/DevToolsCli/viteWebLog',
      category: { id: 'plugins', label: 'Plugins de Vite', order: 1 },
    },
    {
      name: 'repos',
      description: 'CLI multi-repositorio, ramas, commits, PRs y focus con TUI compacta.',
      pagesUrl: 'https://devtoolscli.github.io/repos/',
      htmlUrl: 'https://github.com/DevToolsCli/repos',
      category: { id: 'tools-with-extensions', label: 'Herramientas con extensión', order: 2 },
    },
    {
      name: 'lit-nx-devlayer',
      description: 'CLI y scaffolding Nx + Lit + Vite con TUI, skills y extensión VS Code.',
      pagesUrl: 'https://devtoolscli.github.io/lit-nx-devlayer/',
      htmlUrl: 'https://github.com/DevToolsCli/lit-nx-devlayer',
      category: { id: 'tools-with-extensions', label: 'Herramientas con extensión', order: 2 },
    },
    {
      name: 'auto-openapi',
      description: 'Clientes OpenAPI tipados en node_modules/@api, plugin Vite y extensión VS Code.',
      pagesUrl: 'https://devtoolscli.github.io/auto-openapi/',
      htmlUrl: 'https://github.com/DevToolsCli/auto-openapi',
      category: { id: 'tools-with-extensions', label: 'Herramientas con extensión', order: 2 },
    },
    {
      name: 'lit-template-dx',
      description: 'Extensión VS Code para templates Lit inline (lit.html, css, Emmet y preview).',
      pagesUrl: 'https://devtoolscli.github.io/lit-template-dx/',
      htmlUrl: 'https://github.com/DevToolsCli/lit-template-dx',
      category: { id: 'extensions', label: 'Extensiones de VS Code', order: 3 },
    },
  ];

  const LOGO_SVG = `
    <svg width="18" height="18" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#141619"/>
      <rect x="13" y="13" width="16.5" height="38" rx="3.2" fill="#ffffff"/>
      <rect x="34.5" y="13" width="16.5" height="16.5" rx="3.2" fill="#2899f5"/>
      <rect x="34.5" y="34.5" width="16.5" height="16.5" rx="3.2" fill="#3d424a"/>
      <path d="M19.2 27.6L24 32L19.2 36.4" stroke="#141619" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `.trim();

  const CHEVRON_SVG = `
    <svg class="dt-org__caret" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `.trim();

  const GRID_SVG = `
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="5" height="12" rx="1.2" fill="currentColor"/>
      <rect x="9" y="2" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.8"/>
      <rect x="9" y="9" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.45"/>
    </svg>
  `.trim();

  const STYLES = `
    .dt-org-bar {
      --dt-bg: #f5f5f5;
      --dt-border: #e1e4e8;
      --dt-fg: #242424;
      --dt-muted: #605e5c;
      --dt-accent: #0f6cbd;
      --dt-hover-bg: rgba(0, 0, 0, 0.05);
      --dt-panel-bg: #ffffff;
      --dt-panel-border: #d8dee4;
      --dt-panel-shadow: 0 12px 32px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.06);
      --dt-active-bg: rgba(15, 108, 189, 0.09);
      position: relative;
      z-index: 90;
      width: 100%;
      background: var(--dt-bg);
      border-bottom: 1px solid var(--dt-border);
      color: var(--dt-fg);
      font-family: "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      font-size: 12.5px;
      line-height: 1.4;
    }

    :root[data-theme="dark"] .dt-org-bar {
      --dt-bg: #141619;
      --dt-border: #262b33;
      --dt-fg: #e6edf3;
      --dt-muted: #9aa3b0;
      --dt-accent: #479ef5;
      --dt-hover-bg: rgba(255, 255, 255, 0.07);
      --dt-panel-bg: #1c2026;
      --dt-panel-border: #2f3640;
      --dt-panel-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35);
      --dt-active-bg: rgba(71, 158, 245, 0.14);
    }

    .dt-org__inner {
      width: 100%;
      max-width: 1200px;
      margin: 0 auto;
      padding: 0 24px;
      min-height: 38px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .dt-org__left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .dt-org__home {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--dt-fg);
      text-decoration: none;
      font-weight: 600;
      padding: 4px 7px 4px 4px;
      border-radius: 5px;
      transition: background 0.14s ease, color 0.14s ease;
      white-space: nowrap;
    }

    .dt-org__home:hover {
      background: var(--dt-hover-bg);
      text-decoration: none;
      color: var(--dt-fg);
    }

    .dt-org__home svg {
      display: block;
      flex-shrink: 0;
    }

    .dt-org__sep {
      color: var(--dt-muted);
      opacity: 0.55;
      user-select: none;
    }

    .dt-org__current {
      font-family: "Cascadia Code", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--dt-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .dt-org__right {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .dt-org__link,
    .dt-org__trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 9px;
      border: 1px solid transparent;
      border-radius: 5px;
      background: transparent;
      color: var(--dt-muted);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
      white-space: nowrap;
    }

    .dt-org__link:hover,
    .dt-org__trigger:hover,
    .dt-org__trigger[aria-expanded="true"] {
      background: var(--dt-hover-bg);
      color: var(--dt-fg);
      text-decoration: none;
    }

    .dt-org__trigger[aria-expanded="true"] .dt-org__caret {
      transform: rotate(180deg);
    }

    .dt-org__caret {
      transition: transform 0.16s ease;
    }

    .dt-org__menu-wrap {
      position: relative;
    }

    .dt-org__menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      width: 330px;
      max-width: calc(100vw - 24px);
      background: var(--dt-panel-bg);
      border: 1px solid var(--dt-panel-border);
      border-radius: 8px;
      box-shadow: var(--dt-panel-shadow);
      padding: 6px;
      z-index: 120;
    }

    .dt-org__menu[hidden] {
      display: none;
    }

    .dt-org__menu-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px 6px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--dt-muted);
    }

    .dt-org__list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 360px;
      overflow-y: auto;
    }

    .dt-org__group-label {
      padding: 8px 9px 3px;
      font-size: 10.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--dt-muted);
      border-top: 1px solid var(--dt-border);
      margin-top: 4px;
    }

    .dt-org__group-label:first-child {
      border-top: 0;
      margin-top: 0;
      padding-top: 4px;
    }

    .dt-org__item-link {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 7px 9px;
      border-radius: 6px;
      text-decoration: none;
      color: var(--dt-fg);
      transition: background 0.12s ease;
    }

    .dt-org__item-link:hover {
      background: var(--dt-hover-bg);
      text-decoration: none;
      color: var(--dt-fg);
    }

    .dt-org__item-link[aria-current="page"] {
      background: var(--dt-active-bg);
    }

    .dt-org__item-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .dt-org__item-name {
      font-family: "Cascadia Code", "Cascadia Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--dt-fg);
    }

    .dt-org__item-link[aria-current="page"] .dt-org__item-name {
      color: var(--dt-accent);
    }

    .dt-org__badge {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--dt-accent);
    }

    .dt-org__item-desc {
      font-size: 11.5px;
      color: var(--dt-muted);
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .dt-org__menu-foot {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--dt-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .dt-org__foot-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 8px;
      border-radius: 5px;
      font-size: 12px;
      font-weight: 600;
      color: var(--dt-accent);
      text-decoration: none;
    }

    .dt-org__foot-link:hover {
      background: var(--dt-hover-bg);
      text-decoration: none;
    }

    .dt-org__foot-link--muted {
      font-weight: 500;
      color: var(--dt-muted);
    }

    @media (max-width: 680px) {
      .dt-org__inner {
        padding: 0 14px;
      }
      .dt-org__hide-sm {
        display: none;
      }
    }
  `.trim();

  function injectStyles() {
    if (document.getElementById('devtools-org-nav-style')) return;
    const style = document.createElement('style');
    style.id = 'devtools-org-nav-style';
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  function detectCurrentRepo(mountEl) {
    const explicit = mountEl?.dataset?.devtoolsRepo || document.body?.dataset?.devtoolsRepo;
    if (explicit) return explicit.trim();

    const segments = window.location.pathname.split('/').filter(Boolean);
    if (segments.length > 0 && segments[0] !== '.github') {
      return segments[0];
    }
    return '';
  }

  function resolveToolUrl(tool) {
    return tool.pagesUrl || tool.homepage || tool.htmlUrl;
  }

  function groupToolsByCategory(tools) {
    const groups = new Map();

    for (const tool of tools) {
      const cat = tool.category && typeof tool.category === 'object'
        ? {
            id: String(tool.category.id || DEFAULT_CATEGORY.id),
            label: String(tool.category.label || DEFAULT_CATEGORY.label),
            order: Number.isFinite(Number(tool.category.order))
              ? Number(tool.category.order)
              : DEFAULT_CATEGORY.order,
          }
        : { ...DEFAULT_CATEGORY };

      const existing = groups.get(cat.id);
      if (!existing) {
        groups.set(cat.id, { ...cat, tools: [tool] });
      } else {
        existing.tools.push(tool);
        if (cat.order < existing.order) existing.order = cat.order;
      }
    }

    return Array.from(groups.values()).sort(
      (a, b) => a.order - b.order || a.label.localeCompare(b.label, 'es')
    );
  }

  function renderToolItems(listEl, tools, currentRepo) {
    listEl.innerHTML = '';
    const fragment = document.createDocumentFragment();
    const groups = groupToolsByCategory(tools);

    for (const group of groups) {
      const groupHeading = document.createElement('li');
      groupHeading.className = 'dt-org__group-label';
      groupHeading.setAttribute('role', 'presentation');
      groupHeading.textContent = group.label;
      fragment.appendChild(groupHeading);

      for (const tool of group.tools) {
        const url = resolveToolUrl(tool);
        if (!url) continue;

        const li = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'dt-org__item-link';
        link.href = url;

        const isCurrent =
          Boolean(currentRepo) &&
          String(tool.name).toLowerCase() === currentRepo.toLowerCase();

        if (isCurrent) {
          link.setAttribute('aria-current', 'page');
        }

        const top = document.createElement('div');
        top.className = 'dt-org__item-top';

        const name = document.createElement('span');
        name.className = 'dt-org__item-name';
        name.textContent = tool.name;
        top.appendChild(name);

        if (isCurrent) {
          const badge = document.createElement('span');
          badge.className = 'dt-org__badge';
          badge.textContent = 'Actual';
          top.appendChild(badge);
        }

        const desc = document.createElement('span');
        desc.className = 'dt-org__item-desc';
        desc.textContent = tool.description || 'Herramienta de DevToolsCli.';

        link.append(top, desc);
        li.appendChild(link);
        fragment.appendChild(li);
      }
    }

    listEl.appendChild(fragment);
  }

  async function hydrateFromCatalog(listEl, countEl, currentRepo) {
    try {
      const response = await fetch(REPOS_JSON_URL, {
        cache: 'no-cache',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return;

      const data = await response.json();
      const repos = Array.isArray(data) ? data : data?.repos;
      if (!Array.isArray(repos) || repos.length === 0) return;

      renderToolItems(listEl, repos, currentRepo);
      if (countEl) {
        countEl.textContent = `${repos.length} herramientas`;
      }
    } catch {
      // Mantiene la lista estática de respaldo sin mostrar errores
    }
  }

  function mountOrgBar() {
    injectStyles();

    let nav = document.getElementById('dt-org-nav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'dt-org-nav';
      document.body.prepend(nav);
    }

    const currentRepo = detectCurrentRepo(nav);
    nav.removeAttribute('style');
    nav.className = 'dt-org-bar';
    nav.setAttribute('aria-label', `Navegación de organización ${ORG_NAME}`);

    nav.innerHTML = `
      <div class="dt-org__inner">
        <div class="dt-org__left">
          <a class="dt-org__home" href="${CATALOG_URL}" title="Volver al catálogo principal de ${ORG_NAME}">
            ${LOGO_SVG}
            <span>${ORG_NAME}</span>
          </a>
          ${
            currentRepo
              ? `<span class="dt-org__sep" aria-hidden="true">/</span><span class="dt-org__current">${currentRepo}</span>`
              : ''
          }
        </div>
        <div class="dt-org__right">
          <a class="dt-org__link dt-org__hide-sm" href="${CATALOG_URL}">Catálogo</a>
          <div class="dt-org__menu-wrap">
            <button
              type="button"
              class="dt-org__trigger"
              id="dt-org-menu-btn"
              aria-haspopup="true"
              aria-expanded="false"
              aria-controls="dt-org-menu-panel"
            >
              ${GRID_SVG}
              <span>Herramientas</span>
              ${CHEVRON_SVG}
            </button>
            <div class="dt-org__menu" id="dt-org-menu-panel" role="region" aria-label="Herramientas de ${ORG_NAME}" hidden>
              <div class="dt-org__menu-head">
                <span>Ecosistema ${ORG_NAME}</span>
                <span id="dt-org-count">${FALLBACK_TOOLS.length} herramientas</span>
              </div>
              <ul class="dt-org__list" id="dt-org-list"></ul>
              <div class="dt-org__menu-foot">
                <a class="dt-org__foot-link" href="${CATALOG_URL}">Ver catálogo completo →</a>
                <a class="dt-org__foot-link dt-org__foot-link--muted" href="${ORG_GITHUB_URL}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const trigger = nav.querySelector('#dt-org-menu-btn');
    const panel = nav.querySelector('#dt-org-menu-panel');
    const listEl = nav.querySelector('#dt-org-list');
    const countEl = nav.querySelector('#dt-org-count');

    renderToolItems(listEl, FALLBACK_TOOLS, currentRepo);

    let hydrated = false;
    const setOpen = (open) => {
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.hidden = !open;
      if (open && !hydrated) {
        hydrated = true;
        hydrateFromCatalog(listEl, countEl, currentRepo);
      }
    };

    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      setOpen(panel.hidden);
    });

    document.addEventListener('click', (event) => {
      if (!panel.hidden && !nav.contains(event.target)) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) {
        setOpen(false);
        trigger.focus();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountOrgBar, { once: true });
  } else {
    mountOrgBar();
  }
})();
