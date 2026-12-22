#!/usr/bin/env node

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const CONFIG = {
  org: process.env.GITHUB_ORG || 'DevToolsCli',
  excludedRepos: new Set(['.github']),
  includeArchived: false,
  includeForks: false,
  catalogFilePath: 'docs/catalog.json',
  reposJsonPath: path.join(ROOT_DIR, 'docs', 'repos.json'),
  readmePath: path.join(ROOT_DIR, 'profile', 'README.md'),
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
  'vscode-extension': 'Extensión VS Code',
  plugin: 'Plugin',
  extension: 'Extensión',
};

const START_MARKER = '<!-- REPOS_TABLE:START -->';
const END_MARKER = '<!-- REPOS_TABLE:END -->';

function getNextPageUrl(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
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

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

function normalizeCatalogMetadata(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      category: { ...DEFAULT_CATEGORY },
      types: [],
    };
  }

  const rawCategoryObj =
    raw.category && typeof raw.category === 'object' ? raw.category : null;

  const rawId = rawCategoryObj
    ? rawCategoryObj.id || rawCategoryObj.slug || rawCategoryObj.label
    : raw.category || raw.categoryId || raw.categoryLabel;

  const id = slugify(rawId) || DEFAULT_CATEGORY.id;

  const rawLabel = rawCategoryObj
    ? rawCategoryObj.label || rawCategoryObj.name
    : raw.categoryLabel || (typeof raw.category === 'string' ? raw.category : '');
  const label = String(rawLabel || '').trim() || DEFAULT_CATEGORY.label;

  const rawDesc = rawCategoryObj
    ? rawCategoryObj.description
    : raw.categoryDescription;
  const description = String(rawDesc || '').trim();

  const rawOrder = rawCategoryObj ? rawCategoryObj.order : raw.categoryOrder;
  const parsedOrder = Number(rawOrder);
  const order = Number.isFinite(parsedOrder) ? parsedOrder : DEFAULT_CATEGORY.order;

  const types = Array.isArray(raw.types)
    ? Array.from(
        new Set(
          raw.types
            .map((item) => String(item || '').trim().toLowerCase())
            .filter(Boolean)
        )
      )
    : [];

  return {
    category: {
      id,
      label,
      description,
      order,
    },
    types,
  };
}

async function fetchRepoCatalog(repo, baseHeaders) {
  const owner = repo.owner?.login || CONFIG.org;
  const branch = repo.default_branch ? `?ref=${encodeURIComponent(repo.default_branch)}` : '';
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo.name
  )}/contents/${CONFIG.catalogFilePath}${branch}`;

  try {
    const response = await fetch(url, {
      headers: {
        ...baseHeaders,
        Accept: 'application/vnd.github.raw+json',
      },
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      console.warn(
        `Aviso: no se pudo leer ${CONFIG.catalogFilePath} de ${repo.name} (HTTP ${response.status}).`
      );
      return null;
    }

    const text = await response.text();
    return JSON.parse(text);
  } catch (error) {
    console.warn(
      `Aviso: error al procesar ${CONFIG.catalogFilePath} de ${repo.name}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return null;
  }
}

function normalizeRepo(repo, catalogRaw) {
  const homepage = sanitizeUrl(repo.homepage);
  const pagesUrl = resolvePagesUrl(repo);
  const { category, types } = normalizeCatalogMetadata(catalogRaw);

  return {
    id: repo.id,
    name: repo.name,
    description: (repo.description || '').trim(),
    htmlUrl: repo.html_url,
    homepage,
    hasPages: Boolean(repo.has_pages),
    pagesUrl,
    language: repo.language || null,
    topics: Array.isArray(repo.topics) ? [...repo.topics].sort() : [],
    category,
    types,
    stars: Number(repo.stargazers_count) || 0,
    forks: Number(repo.forks_count) || 0,
    pushedAt: repo.pushed_at || repo.updated_at || null,
    license:
      repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION'
        ? repo.license.spdx_id
        : null,
  };
}

function buildCategoriesSummary(repos) {
  const map = new Map();

  for (const repo of repos) {
    const cat = repo.category || DEFAULT_CATEGORY;
    const existing = map.get(cat.id);

    if (!existing) {
      map.set(cat.id, {
        id: cat.id,
        label: cat.label,
        description: cat.description || '',
        order: Number.isFinite(cat.order) ? cat.order : DEFAULT_CATEGORY.order,
        count: 1,
      });
    } else {
      existing.count += 1;
      if (Number.isFinite(cat.order) && cat.order < existing.order) {
        existing.order = cat.order;
      }
      if (!existing.description && cat.description) {
        existing.description = cat.description;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => a.order - b.order || a.label.localeCompare(b.label, 'es')
  );
}

async function fetchOrgRepos() {
  let url = `https://api.github.com/orgs/${encodeURIComponent(CONFIG.org)}/repos?per_page=100&type=public&sort=pushed`;
  const allRepos = [];
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `${CONFIG.org}-catalog-sync`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  while (url) {
    const response = await fetch(url, { headers });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`GitHub API error (HTTP ${response.status}): ${body.slice(0, 300)}`);
    }

    const page = await response.json();
    if (Array.isArray(page)) {
      allRepos.push(...page);
    }

    url = getNextPageUrl(response.headers.get('link'));
  }

  const eligible = allRepos.filter((repo) => {
    if (repo.private) return false;
    if (CONFIG.excludedRepos.has(repo.name)) return false;
    if (!CONFIG.includeArchived && repo.archived) return false;
    if (!CONFIG.includeForks && repo.fork) return false;
    return true;
  });

  const enriched = await Promise.all(
    eligible.map(async (repo) => {
      const catalogRaw = await fetchRepoCatalog(repo, headers);
      return normalizeRepo(repo, catalogRaw);
    })
  );

  return enriched.sort((a, b) => {
    const orderDiff = (a.category?.order ?? 99) - (b.category?.order ?? 99);
    if (orderDiff !== 0) return orderDiff;
    const timeA = a.pushedAt ? Date.parse(a.pushedAt) : 0;
    const timeB = b.pushedAt ? Date.parse(b.pushedAt) : 0;
    return timeB - timeA || a.name.localeCompare(b.name);
  });
}

async function readExistingJson(filePath) {
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function escapeMarkdownCell(value) {
  return String(value || '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n+/g, ' ')
    .trim();
}

function formatTypeLabels(types) {
  if (!Array.isArray(types) || types.length === 0) return '—';
  return types
    .map((type) => `\`${escapeMarkdownCell(TYPE_LABELS[type] || type)}\``)
    .join(' · ');
}

function buildReadmeTable(repos, categories) {
  if (repos.length === 0) {
    return '_No hay repositorios públicos listados actualmente._';
  }

  const sections = [];

  for (const category of categories) {
    const groupRepos = repos.filter((repo) => (repo.category?.id || DEFAULT_CATEGORY.id) === category.id);
    if (groupRepos.length === 0) continue;

    const lines = [`#### ${escapeMarkdownCell(category.label)}`];
    if (category.description) {
      lines.push('', `_${escapeMarkdownCell(category.description)}_`);
    }
    lines.push(
      '',
      '| Repositorio | Tipo | Descripción | Docs |',
      '| :--- | :--- | :--- | :--- |'
    );

    for (const repo of groupRepos) {
      const nameLink = `[**${escapeMarkdownCell(repo.name)}**](${repo.htmlUrl})`;
      const typesCell = formatTypeLabels(repo.types);
      const description = escapeMarkdownCell(
        repo.description || 'Herramienta de desarrollo de DevToolsCli.'
      );
      const docsUrl = repo.pagesUrl || repo.homepage;
      const docsCell = docsUrl ? `[Ver docs](${docsUrl})` : '—';

      lines.push(`| ${nameLink} | ${typesCell} | ${description} | ${docsCell} |`);
    }

    sections.push(lines.join('\n'));
  }

  return sections.join('\n\n');
}

async function updateReadme(repos, categories) {
  const current = await readFile(CONFIG.readmePath, 'utf8');
  const startIdx = current.indexOf(START_MARKER);
  const endIdx = current.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `No se encontraron los marcadores ${START_MARKER} / ${END_MARKER} en profile/README.md`
    );
  }

  const table = buildReadmeTable(repos, categories);
  const replacement = `${START_MARKER}\n${table}\n${END_MARKER}`;
  const updated =
    current.slice(0, startIdx) + replacement + current.slice(endIdx + END_MARKER.length);

  if (updated !== current) {
    await writeFile(CONFIG.readmePath, updated, 'utf8');
    return true;
  }
  return false;
}

async function updateReposJson(repos, categories) {
  const existing = await readExistingJson(CONFIG.reposJsonPath);
  const existingRepos = Array.isArray(existing?.repos) ? existing.repos : null;
  const existingCategories = Array.isArray(existing?.categories) ? existing.categories : null;
  const changed =
    JSON.stringify(existingRepos) !== JSON.stringify(repos) ||
    JSON.stringify(existingCategories) !== JSON.stringify(categories);

  // Evita commits vacíos que solo cambian la marca de tiempo cuando ningún repo cambió.
  const generatedAt =
    !changed && typeof existing?.generatedAt === 'string'
      ? existing.generatedAt
      : new Date().toISOString();

  const payload = {
    org: CONFIG.org,
    generatedAt,
    count: repos.length,
    categories,
    repos,
  };

  const nextContent = `${JSON.stringify(payload, null, 2)}\n`;
  let currentContent = '';
  try {
    currentContent = await readFile(CONFIG.reposJsonPath, 'utf8');
  } catch {
    currentContent = '';
  }

  if (nextContent !== currentContent) {
    await writeFile(CONFIG.reposJsonPath, nextContent, 'utf8');
    return true;
  }
  return false;
}

async function main() {
  const repos = await fetchOrgRepos();
  const categories = buildCategoriesSummary(repos);
  const jsonChanged = await updateReposJson(repos, categories);
  const readmeChanged = await updateReadme(repos, categories);

  console.log(
    `Sincronización completada (${repos.length} repositorios, ${categories.length} categorías) · repos.json: ${
      jsonChanged ? 'actualizado' : 'sin cambios'
    } · README.md: ${readmeChanged ? 'actualizado' : 'sin cambios'}`
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
