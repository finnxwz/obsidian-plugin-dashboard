import type { EcosystemGap, HistoryDataset, LiveSource } from '../types/stats';

const OBSIDIAN_STATS_URL =
  'https://raw.githubusercontent.com/obsidianmd/obsidian-releases/HEAD/community-plugin-stats.json';

const OBSIDIAN_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min (Obsidian commits ~1x/day)
const GITHUB_AUTO_CACHE_TTL_MS = 60 * 1000; // 60 s for automatic page-load deduplication
const GITHUB_CACHE_PREFIX = 'obsidian-dashboard-gh-live:';

interface RawStatsEntry {
  downloads?: number;
  updated?: number;
}

interface GitHubReleaseAsset {
  name?: string;
  download_count?: number;
}

interface GitHubRelease {
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

interface CachedGitHubCount {
  downloads: number;
  fetchedAt: number;
}

interface RepoLiveResult {
  downloads: number | null;
  rateLimited: boolean;
}

export interface LiveSyncResult {
  dataset: HistoryDataset;
  syncedAt: string;
  source: LiveSource;
  message: string;
}

let cachedObsidianStats: {
  data: Record<string, RawStatsEntry>;
  fetchedAt: number;
} | null = null;

function readSessionCache(repo: string): CachedGitHubCount | null {
  try {
    const raw = sessionStorage.getItem(`${GITHUB_CACHE_PREFIX}${repo.toLowerCase()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGitHubCount;
    if (
      typeof parsed?.downloads === 'number' &&
      typeof parsed?.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < GITHUB_AUTO_CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeSessionCache(repo: string, downloads: number): void {
  try {
    const payload: CachedGitHubCount = { downloads, fetchedAt: Date.now() };
    sessionStorage.setItem(`${GITHUB_CACHE_PREFIX}${repo.toLowerCase()}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/access errors
  }
}

async function fetchObsidianStats(
  signal?: AbortSignal
): Promise<Record<string, RawStatsEntry> | null> {
  if (cachedObsidianStats && Date.now() - cachedObsidianStats.fetchedAt < OBSIDIAN_CACHE_TTL_MS) {
    return cachedObsidianStats.data;
  }

  try {
    const res = await fetch(OBSIDIAN_STATS_URL, {
      signal,
      cache: 'no-cache',
    });
    if (!res.ok) return cachedObsidianStats?.data ?? null;
    const data = (await res.json()) as Record<string, RawStatsEntry>;
    cachedObsidianStats = { data, fetchedAt: Date.now() };
    return data;
  } catch (err) {
    if (signal?.aborted) throw err;
    return cachedObsidianStats?.data ?? null;
  }
}

/**
 * Mirrors Obsidian's official stats aggregation:
 * sums `download_count` of the `manifest.json` asset across all published
 * (non-draft, non-prerelease) GitHub releases of the plugin repository.
 */
async function fetchRepoManifestDownloads(
  repo: string,
  forceRefresh: boolean,
  signal?: AbortSignal
): Promise<RepoLiveResult> {
  if (!repo || !repo.includes('/')) {
    return { downloads: null, rateLimited: false };
  }

  if (!forceRefresh) {
    const cached = readSessionCache(repo);
    if (cached) {
      return { downloads: cached.downloads, rateLimited: false };
    }
  }

  let total = 0;
  const maxPages = 20;

  try {
    for (let page = 1; page <= maxPages; page++) {
      const url = `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`;
      const res = await fetch(url, {
        signal,
        cache: forceRefresh ? 'no-store' : 'default',
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });

      if (res.status === 403 || res.status === 429) {
        return { downloads: null, rateLimited: true };
      }
      if (!res.ok) {
        return { downloads: null, rateLimited: false };
      }

      const releases = (await res.json()) as GitHubRelease[];
      if (!Array.isArray(releases)) {
        return { downloads: null, rateLimited: false };
      }

      for (const release of releases) {
        if (release.draft || release.prerelease) continue;
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const manifest = assets.find((asset) => asset.name === 'manifest.json');
        if (typeof manifest?.download_count === 'number') {
          total += manifest.download_count;
        }
      }

      if (releases.length < 100) {
        break;
      }
    }

    writeSessionCache(repo, total);
    return { downloads: total, rateLimited: false };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { downloads: null, rateLimited: false };
  }
}

function computeClientEcosystemGap(
  downloads: number,
  sortedDownloads: Array<{ id: string; downloads: number }>
): EcosystemGap {
  const totalPlugins = sortedDownloads.length;
  if (totalPlugins === 0) {
    return {
      rank: 1,
      totalPlugins: 0,
      percentile: 0,
      nextRank: null,
      downloadsToNextRank: null,
    };
  }

  let higherCount = 0;
  let lastHigher: { id: string; downloads: number } | null = null;
  for (let i = 0; i < sortedDownloads.length; i++) {
    if (sortedDownloads[i].downloads > downloads) {
      higherCount++;
      lastHigher = sortedDownloads[i];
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
    };
  }

  const nextTierDownloads = lastHigher.downloads;
  const downloadsToNextRank = Math.max(1, nextTierDownloads - downloads);

  let higherThanNextTier = 0;
  for (let i = 0; i < sortedDownloads.length; i++) {
    if (sortedDownloads[i].downloads > nextTierDownloads) {
      higherThanNextTier++;
    } else {
      break;
    }
  }

  return {
    rank,
    totalPlugins,
    percentile,
    nextRank: higherThanNextTier + 1,
    downloadsToNextRank,
    nextRankPluginName: null,
  };
}

export async function loadStaticHistory(): Promise<HistoryDataset> {
  const baseUrl = import.meta.env.BASE_URL || './';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const res = await fetch(`${normalizedBase}data/history.json`, {
    cache: 'no-cache',
  });
  if (!res.ok) {
    throw new Error(`Historische Daten konnten nicht geladen werden (HTTP ${res.status}).`);
  }
  return (await res.json()) as HistoryDataset;
}

export async function mergeLiveObsidianStats(
  dataset: HistoryDataset,
  options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
): Promise<LiveSyncResult> {
  const { forceRefresh = false, signal } = options;

  const [obsidianStats, repoResults] = await Promise.all([
    fetchObsidianStats(signal),
    Promise.all(
      dataset.plugins.map(async (plugin) => ({
        id: plugin.id,
        result: await fetchRepoManifestDownloads(plugin.repo, forceRefresh, signal),
      }))
    ),
  ]);

  const githubById = new Map<string, RepoLiveResult>(
    repoResults.map((entry) => [entry.id, entry.result])
  );

  const githubSuccessCount = repoResults.filter((e) => e.result.downloads !== null).length;
  const anyRateLimited = repoResults.some((e) => e.result.rateLimited);

  if (!obsidianStats && githubSuccessCount === 0) {
    throw new Error(
      anyRateLimited
        ? 'GitHub-API-Limit erreicht und Obsidian-Datei nicht erreichbar.'
        : 'Weder GitHub noch Obsidian-Statistiken erreichbar.'
    );
  }

  const latestExisting = dataset.history[dataset.history.length - 1];
  const todayUtc = new Date().toISOString().slice(0, 10);
  const targetDate =
    latestExisting && latestExisting.date > todayUtc ? latestExisting.date : todayUtc;

  // Build effective download count per plugin: never dip below Obsidian's official count
  const effectiveDownloadsById = new Map<string, number>();
  for (const plugin of dataset.plugins) {
    const obsidianVal = obsidianStats?.[plugin.id]?.downloads;
    const snapshotVal = latestExisting?.plugins[plugin.id]?.downloads;
    const baseline =
      typeof obsidianVal === 'number'
        ? obsidianVal
        : typeof snapshotVal === 'number'
        ? snapshotVal
        : 0;
    const githubVal = githubById.get(plugin.id)?.downloads;
    const effective =
      typeof githubVal === 'number' ? Math.max(baseline, githubVal) : baseline;
    effectiveDownloadsById.set(plugin.id, effective);
  }

  // Merge effective live counts into ecosystem index for consistent live ranking
  let sortedDownloads: Array<{ id: string; downloads: number }> | null = null;
  let ranks: Map<string, number> | null = null;

  if (obsidianStats) {
    const mergedMap = new Map<string, number>();
    for (const [id, entry] of Object.entries(obsidianStats)) {
      mergedMap.set(id, typeof entry?.downloads === 'number' ? entry.downloads : 0);
    }
    for (const [id, dl] of effectiveDownloadsById.entries()) {
      mergedMap.set(id, dl);
    }

    sortedDownloads = Array.from(mergedMap.entries())
      .map(([id, downloads]) => ({ id, downloads }))
      .sort((a, b) => b.downloads - a.downloads);

    ranks = new Map<string, number>();
    let currentRank = 1;
    for (let i = 0; i < sortedDownloads.length; i++) {
      if (i > 0 && sortedDownloads[i].downloads < sortedDownloads[i - 1].downloads) {
        currentRank = i + 1;
      }
      ranks.set(sortedDownloads[i].id, currentRank);
    }
  }

  const pluginsDay: Record<string, { downloads: number; rank: number | null }> = {};
  const nextEcosystem: Record<string, EcosystemGap> = { ...dataset.ecosystem };
  let portfolioDownloads = 0;

  for (const plugin of dataset.plugins) {
    const dl = effectiveDownloadsById.get(plugin.id) ?? 0;
    const prevRank = latestExisting?.plugins[plugin.id]?.rank ?? null;
    portfolioDownloads += dl;

    pluginsDay[plugin.id] = {
      downloads: dl,
      rank: ranks ? (ranks.get(plugin.id) ?? prevRank) : prevRank,
    };

    if (sortedDownloads) {
      const existingGap = dataset.ecosystem[plugin.id];
      const liveGap = computeClientEcosystemGap(dl, sortedDownloads);
      nextEcosystem[plugin.id] = {
        ...liveGap,
        nextRankPluginName:
          existingGap && existingGap.rank === liveGap.rank
            ? existingGap.nextRankPluginName
            : liveGap.nextRankPluginName,
      };
    }
  }

  const nextHistory = [...dataset.history];
  const mergedSnapshot = {
    date: targetDate,
    totalPlugins: sortedDownloads
      ? sortedDownloads.length
      : latestExisting?.totalPlugins ?? 0,
    plugins: pluginsDay,
  };

  const hasIntradayIncrease =
    Boolean(latestExisting) &&
    latestExisting.date === targetDate &&
    githubSuccessCount > 0 &&
    dataset.plugins.some((plugin) => {
      const prevDl = latestExisting.plugins[plugin.id]?.downloads ?? 0;
      const nextDl = effectiveDownloadsById.get(plugin.id) ?? 0;
      return nextDl > prevDl;
    });

  if (hasIntradayIncrease) {
    // Keep Obsidian's 00:15 UTC snapshot intact so yesterday's 24h delta isn't inflated into a 30–47h bucket
    nextHistory.push({ ...mergedSnapshot, isLive: true });
  } else if (latestExisting && latestExisting.date === targetDate) {
    nextHistory[nextHistory.length - 1] = mergedSnapshot;
  } else {
    nextHistory.push(mergedSnapshot);
  }

  const existingPortfolio = dataset.portfolioRankEquivalent;
  const nextPortfolioRank = sortedDownloads
    ? (() => {
        const livePortfolio = computeClientEcosystemGap(portfolioDownloads, sortedDownloads);
        return {
          ...livePortfolio,
          nextRankPluginName:
            existingPortfolio && existingPortfolio.rank === livePortfolio.rank
              ? existingPortfolio.nextRankPluginName
              : livePortfolio.nextRankPluginName,
        };
      })()
    : existingPortfolio;

  const isFullGitHubLive =
    dataset.plugins.length > 0 && githubSuccessCount === dataset.plugins.length;
  const source: LiveSource = isFullGitHubLive ? 'github-live' : 'obsidian-daily';

  const message = isFullGitHubLive
    ? 'Echtzeit-Abgleich über GitHub-Releases (manifest.json)'
    : anyRateLimited
    ? 'GitHub-API-Limit erreicht (60/Std.) – zeige täglichen Obsidian-Stand (~01:15 Uhr)'
    : 'Täglicher Obsidian-Stand von obsidianmd/obsidian-releases (~01:15 Uhr)';

  return {
    syncedAt: new Date().toISOString(),
    source,
    message,
    dataset: {
      ...dataset,
      ecosystem: nextEcosystem,
      portfolioRankEquivalent: nextPortfolioRank,
      history: nextHistory,
    },
  };
}
