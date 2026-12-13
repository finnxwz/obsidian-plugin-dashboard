import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const CONFIG_PATH = path.join(ROOT_DIR, 'config', 'plugins.config.json');
export const HISTORY_PATH = path.join(ROOT_DIR, 'public', 'data', 'history.json');

export const OBSIDIAN_RAW_BASE =
  'https://raw.githubusercontent.com/obsidianmd/obsidian-releases';
export const OBSIDIAN_API_BASE =
  'https://api.github.com/repos/obsidianmd/obsidian-releases';

export function githubHeaders() {
  const headers = {
    'User-Agent': 'obsidian-plugin-dashboard-bot',
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function readConfig() {
  const raw = await fs.readFile(CONFIG_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    githubUsername: String(parsed.githubUsername || '').trim(),
    include: Array.isArray(parsed.include) ? parsed.include.map(String) : [],
    exclude: Array.isArray(parsed.exclude) ? parsed.exclude.map(String) : [],
    historyStartDate: parsed.historyStartDate || '2026-10-01',
  };
}

export function cleanDescription(desc) {
  if (!desc) return '';
  return String(desc)
    .replace(/\s*-\s*This plugin has not been manually reviewed by Obsidian staff\.?\s*$/i, '')
    .trim();
}

export async function fetchJsonWithRetry(url, options = {}, retries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastError;
}

export async function discoverPlugins(config) {
  const allPlugins = await fetchJsonWithRetry(
    `${OBSIDIAN_RAW_BASE}/HEAD/community-plugins.json`,
    { headers: { 'User-Agent': 'obsidian-plugin-dashboard-bot' } }
  );

  const usernameLower = config.githubUsername.toLowerCase();
  const includeSet = new Set(config.include.map((id) => id.toLowerCase()));
  const excludeSet = new Set(config.exclude.map((id) => id.toLowerCase()));

  const matched = allPlugins.filter((plugin) => {
    const idLower = String(plugin.id || '').toLowerCase();
    if (excludeSet.has(idLower)) return false;
    if (includeSet.has(idLower)) return true;
    const repoLower = String(plugin.repo || '').toLowerCase();
    return usernameLower.length > 0 && repoLower.startsWith(`${usernameLower}/`);
  });

  return {
    allPluginsById: new Map(allPlugins.map((p) => [p.id, p])),
    matchedPlugins: matched.map((p) => ({
      id: p.id,
      name: p.name,
      author: p.author,
      description: cleanDescription(p.description),
      repo: p.repo,
    })),
  };
}

/**
 * Computes standard competition rank (1224 ranking):
 * rank = count(plugins with downloads > myDownloads) + 1
 */
export function buildRankIndex(statsObj) {
  const entries = Object.entries(statsObj)
    .map(([id, value]) => ({
      id,
      downloads: typeof value?.downloads === 'number' ? value.downloads : 0,
    }))
    .sort((a, b) => b.downloads - a.downloads);

  const totalPlugins = entries.length;
  const ranks = new Map();

  let currentRank = 1;
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].downloads < entries[i - 1].downloads) {
      currentRank = i + 1;
    }
    ranks.set(entries[i].id, currentRank);
  }

  return { entries, ranks, totalPlugins };
}

export function computeEcosystemGap(downloads, rankIndex, allPluginsById) {
  const { entries, totalPlugins } = rankIndex;
  if (totalPlugins === 0) {
    return {
      rank: 1,
      totalPlugins: 0,
      percentile: 0,
      nextRank: null,
      downloadsToNextRank: null,
      nextRankPluginName: null,
    };
  }

  // Find index of first plugin with downloads <= myDownloads
  let higherCount = 0;
  let lastHigher = null;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].downloads > downloads) {
      higherCount++;
      lastHigher = entries[i];
    } else {
      break;
    }
  }

  const rank = higherCount + 1;
  const percentile = Number(((rank / totalPlugins) * 100).toFixed(1));

  if (!lastHigher) {
    return {
      rank: 1,
      totalPlugins,
      percentile,
      nextRank: null,
      downloadsToNextRank: 0,
      nextRankPluginName: null,
    };
  }

  const nextTierDownloads = lastHigher.downloads;
  const downloadsToNextRank = Math.max(1, nextTierDownloads - downloads);

  // What rank would reaching nextTierDownloads give?
  let higherThanNextTier = 0;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].downloads > nextTierDownloads) {
      higherThanNextTier++;
    } else {
      break;
    }
  }
  const nextRank = higherThanNextTier + 1;
  const nextPluginMeta = allPluginsById?.get(lastHigher.id);

  return {
    rank,
    totalPlugins,
    percentile,
    nextRank,
    downloadsToNextRank,
    nextRankPluginName: nextPluginMeta?.name || lastHigher.id,
  };
}

export async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export async function writeHistoryFile(dataset) {
  await fs.mkdir(path.dirname(HISTORY_PATH), { recursive: true });
  await fs.writeFile(HISTORY_PATH, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
}
