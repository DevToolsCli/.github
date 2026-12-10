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
  reposJsonPath: path.join(ROOT_DIR, 'docs', 'repos.json'),
  readmePath: path.join(ROOT_DIR, 'profile', 'README.md'),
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
    language: repo.language || null,
    topics: Array.isArray(repo.topics) ? [...repo.topics].sort() : [],
    stars: Number(repo.stargazers_count) || 0,
    forks: Number(repo.forks_count) || 0,
    pushedAt: repo.pushed_at || repo.updated_at || null,
    license:
      repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION'
        ? repo.license.spdx_id
        : null,
  };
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

  return allRepos
    .filter((repo) => {
      if (repo.private) return false;
      if (CONFIG.excludedRepos.has(repo.name)) return false;
      if (!CONFIG.includeArchived && repo.archived) return false;
      if (!CONFIG.includeForks && repo.fork) return false;
      return true;
    })
    .map(normalizeRepo)
    .sort((a, b) => {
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

function buildReadmeTable(repos) {
  if (repos.length === 0) {
    return '_No hay repositorios públicos listados actualmente._';
  }

  const lines = [
    '| Repositorio | Descripción | Lenguaje | Docs |',
    '| :--- | :--- | :--- | :--- |',
  ];

  for (const repo of repos) {
    const nameLink = `[**${escapeMarkdownCell(repo.name)}**](${repo.htmlUrl})`;
    const description = escapeMarkdownCell(
      repo.description || 'Herramienta de desarrollo de DevToolsCli.'
    );
    const language = repo.language ? `\`${escapeMarkdownCell(repo.language)}\`` : '—';
    const docsUrl = repo.pagesUrl || repo.homepage;
    const docsCell = docsUrl ? `[Ver docs](${docsUrl})` : '—';

    lines.push(`| ${nameLink} | ${description} | ${language} | ${docsCell} |`);
  }

  return lines.join('\n');
}

async function updateReadme(repos) {
  const current = await readFile(CONFIG.readmePath, 'utf8');
  const startIdx = current.indexOf(START_MARKER);
  const endIdx = current.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `No se encontraron los marcadores ${START_MARKER} / ${END_MARKER} en profile/README.md`
    );
  }

  const table = buildReadmeTable(repos);
  const replacement = `${START_MARKER}\n${table}\n${END_MARKER}`;
  const updated =
    current.slice(0, startIdx) + replacement + current.slice(endIdx + END_MARKER.length);

  if (updated !== current) {
    await writeFile(CONFIG.readmePath, updated, 'utf8');
    return true;
  }
  return false;
}

async function updateReposJson(repos) {
  const existing = await readExistingJson(CONFIG.reposJsonPath);
  const existingRepos = Array.isArray(existing?.repos) ? existing.repos : null;
  const reposChanged = JSON.stringify(existingRepos) !== JSON.stringify(repos);

  // Evita commits vacíos que solo cambian la marca de tiempo cuando ningún repo cambió.
  const generatedAt =
    !reposChanged && typeof existing?.generatedAt === 'string'
      ? existing.generatedAt
      : new Date().toISOString();

  const payload = {
    org: CONFIG.org,
    generatedAt,
    count: repos.length,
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
  const jsonChanged = await updateReposJson(repos);
  const readmeChanged = await updateReadme(repos);

  console.log(
    `Sincronización completada (${repos.length} repositorios) · repos.json: ${
      jsonChanged ? 'actualizado' : 'sin cambios'
    } · README.md: ${readmeChanged ? 'actualizado' : 'sin cambios'}`
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
