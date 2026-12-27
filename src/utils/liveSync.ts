import type {
  EcosystemGap,
  EcosystemTierTarget,
  HistoryDataset,
  LiveSource,
  PluginMeta,
  PluginRelease,
} from '../types/stats';

const OBSIDIAN_STATS_URL =
  'https://raw.githubusercontent.com/obsidianmd/obsidian-releases/HEAD/community-plugin-stats.json';
const OBSIDIAN_PLUGINS_URL =
  'https://raw.githubusercontent.com/obsidianmd/obsidian-releases/HEAD/community-plugins.json';

const OBSIDIAN_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min
const PLUGINS_META_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min
const GITHUB_AUTO_CACHE_TTL_MS = 60 * 1000; // 60 s for auto-load deduplication
const GITHUB_CACHE_PREFIX = 'obsidian-dashboard-gh-live-v2:';

const PERCENTILE_TIERS = [75, 50, 25, 10, 5, 1];

interface RawStatsEntry {
  downloads?: number;
  updated?: number;
  [version: string]: number | undefined;
}

interface RawCommunityPlugin {
  id: string;
  name: string;
}

interface GitHubReleaseAsset {
  name?: string;
  download_count?: number;
}

interface GitHubRelease {
  tag_name?: string;
  name?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  created_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

interface CachedGitHubRepoData {
  downloads: number;
  releases: PluginRelease[];
  fetchedAt: number;
}

interface RepoLiveResult {
  downloads: number | null;
  releases: PluginRelease[] | null;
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

let cachedPluginNames: {
  namesById: Map<string, string>;
  fetchedAt: number;
} | null = null;

function readSessionCache(repo: string): CachedGitHubRepoData | null {
  try {
    const raw = sessionStorage.getItem(`${GITHUB_CACHE_PREFIX}${repo.toLowerCase()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGitHubRepoData;
    if (
      typeof parsed?.downloads === 'number' &&
      Array.isArray(parsed?.releases) &&
      typeof parsed?.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < GITHUB_AUTO_CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeSessionCache(repo: string, downloads: number, releases: PluginRelease[]): void {
  try {
    const payload: CachedGitHubRepoData = {
      downloads,
      releases,
      fetchedAt: Date.now(),
    };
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

async function fetchCommunityPluginNames(signal?: AbortSignal): Promise<Map<string, string> | null> {
  if (cachedPluginNames && Date.now() - cachedPluginNames.fetchedAt < PLUGINS_META_CACHE_TTL_MS) {
    return cachedPluginNames.namesById;
  }

  try {
    const res = await fetch(OBSIDIAN_PLUGINS_URL, {
      signal,
      cache: 'default',
    });
    if (!res.ok) return cachedPluginNames?.namesById ?? null;
    const list = (await res.json()) as RawCommunityPlugin[];
    if (!Array.isArray(list)) return cachedPluginNames?.namesById ?? null;
    const namesById = new Map<string, string>();
    for (const item of list) {
      if (item?.id && item?.name) {
        namesById.set(item.id, item.name);
      }
    }
    cachedPluginNames = { namesById, fetchedAt: Date.now() };
    return namesById;
  } catch (err) {
    if (signal?.aborted) throw err;
    return cachedPluginNames?.namesById ?? null;
  }
}

/**
 * Fetches live version download metrics from GitHub:
 * - sums `manifest.json` downloads (mirrors Obsidian's official stats)
 * - extracts per-version breakdown including `main.js` and publish dates (0 extra calls)
 */
async function fetchRepoVersionsLive(
  plugin: PluginMeta,
  forceRefresh: boolean,
  signal?: AbortSignal
): Promise<RepoLiveResult> {
  if (!plugin.repo || !plugin.repo.includes('/')) {
    return { downloads: null, releases: null, rateLimited: false };
  }

  if (!forceRefresh) {
    const cached = readSessionCache(plugin.repo);
    if (cached) {
      return {
        downloads: cached.downloads,
        releases: cached.releases,
        rateLimited: false,
      };
    }
  }

  let total = 0;
  const parsedReleases: PluginRelease[] = [];
  const maxPages = 20;

  try {
    for (let page = 1; page <= maxPages; page++) {
      const url = `https://api.github.com/repos/${plugin.repo}/releases?per_page=100&page=${page}`;
      const res = await fetch(url, {
        signal,
        cache: forceRefresh ? 'no-store' : 'default',
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });

      if (res.status === 403 || res.status === 429) {
        return { downloads: null, releases: null, rateLimited: true };
      }
      if (!res.ok) {
        return { downloads: null, releases: null, rateLimited: false };
      }

      const releases = (await res.json()) as GitHubRelease[];
      if (!Array.isArray(releases)) {
        return { downloads: null, releases: null, rateLimited: false };
      }

      for (const release of releases) {
        if (release.draft || release.prerelease) continue;
        const assets = Array.isArray(release.assets) ? release.assets : [];
        const manifest = assets.find((asset) => asset.name === 'manifest.json');
        const mainJs = assets.find((asset) => asset.name === 'main.js');
        const stylesCss = assets.find((asset) => asset.name === 'styles.css');

        const manifestDownloads =
          typeof manifest?.download_count === 'number' ? manifest.download_count : 0;
        const mainJsDownloads =
          typeof mainJs?.download_count === 'number' ? mainJs.download_count : null;
        const stylesCssDownloads =
          typeof stylesCss?.download_count === 'number' ? stylesCss.download_count : null;

        total += manifestDownloads;

        const iso = release.published_at || release.created_at || null;
        const tag = release.tag_name || release.name || 'unbenannt';

        parsedReleases.push({
          pluginId: plugin.id,
          pluginName: plugin.name,
          tag,
          name: release.name || tag,
          publishedDate: iso ? iso.slice(0, 10) : null,
          publishedAt: iso,
          manifestDownloads,
          mainJsDownloads,
          stylesCssDownloads,
          isLatest: false,
          url: release.html_url || null,
          source: 'github',
        });
      }

      if (releases.length < 100) {
        break;
      }
    }

    parsedReleases.sort((a, b) => {
      const timeA = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const timeB = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return timeB - timeA;
    });
    if (parsedReleases.length > 0) {
      parsedReleases[0].isLatest = true;
    }

    writeSessionCache(plugin.repo, total, parsedReleases);
    return { downloads: total, releases: parsedReleases, rateLimited: false };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { downloads: null, releases: null, rateLimited: false };
  }
}

function compareSemverDesc(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length);
  for (let i = 0; i < len; i++) {
    const diff = (cleanB[i] ?? 0) - (cleanA[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return b.localeCompare(a);
}

function buildFallbackReleasesFromObsidian(
  plugin: PluginMeta,
  entry: RawStatsEntry | undefined
): PluginRelease[] {
  if (!entry) return [];
  const versions = Object.entries(entry)
    .filter(([key, val]) => key !== 'downloads' && key !== 'updated' && typeof val === 'number')
    .map(([tag, count]) => ({ tag, count: count as number }))
    .sort((a, b) => compareSemverDesc(a.tag, b.tag));

  return versions.map((v, idx) => ({
    pluginId: plugin.id,
    pluginName: plugin.name,
    tag: v.tag,
    name: v.tag,
    publishedDate: null,
    publishedAt: null,
    manifestDownloads: v.count,
    mainJsDownloads: null,
    stylesCssDownloads: null,
    isLatest: idx === 0,
    url: `https://github.com/${plugin.repo}/releases/tag/${encodeURIComponent(v.tag)}`,
    source: 'obsidian',
  }));
}

function computeNextTierTarget(
  downloads: number,
  currentPercentile: number,
  sortedDownloads: Array<{ id: string; downloads: number }>
): EcosystemTierTarget | null {
  const totalPlugins = sortedDownloads.length;
  if (totalPlugins === 0) return null;

  const targetTier = PERCENTILE_TIERS.find((tier) => tier < currentPercentile);
  if (targetTier === undefined) return null;

  const targetRank = Math.max(1, Math.floor((targetTier / 100) * totalPlugins));
  const thresholdEntry = sortedDownloads[Math.min(totalPlugins - 1, targetRank - 1)];
  if (!thresholdEntry) return null;

  const targetDownloads = thresholdEntry.downloads;
  const downloadsRemaining = Math.max(1, targetDownloads - downloads);

  return {
    label: `Top ${targetTier}\u00A0%`,
    targetPercentile: targetTier,
    targetRank,
    targetDownloads,
    downloadsRemaining,
  };
}

function computeClientEcosystemGap(
  downloads: number,
  sortedDownloads: Array<{ id: string; downloads: number }>,
  pluginNamesById: Map<string, string> | null
): EcosystemGap {
  const totalPlugins = sortedDownloads.length;
  if (totalPlugins === 0) {
    return {
      rank: 1,
      totalPlugins: 0,
      percentile: 0,
      nextRank: null,
      downloadsToNextRank: null,
      nextRankPluginName: null,
      nextTierTarget: null,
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
  const nextTierTarget = computeNextTierTarget(downloads, percentile, sortedDownloads);

  if (!lastHigher) {
    return {
      rank: 1,
      totalPlugins,
      percentile,
      nextRank: null,
      downloadsToNextRank: 0,
      nextRankPluginName: null,
      nextTierTarget: null,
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

  const resolvedName = pluginNamesById?.get(lastHigher.id) ?? null;

  return {
    rank,
    totalPlugins,
    percentile,
    nextRank: higherThanNextTier + 1,
    downloadsToNextRank,
    nextRankPluginName: resolvedName,
    nextTierTarget,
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

  const [obsidianStats, pluginNamesById, repoResults] = await Promise.all([
    fetchObsidianStats(signal),
    fetchCommunityPluginNames(signal),
    Promise.all(
      dataset.plugins.map(async (plugin) => ({
        plugin,
        result: await fetchRepoVersionsLive(plugin, forceRefresh, signal),
      }))
    ),
  ]);

  const githubById = new Map<string, RepoLiveResult>(
    repoResults.map((entry) => [entry.plugin.id, entry.result])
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

  const effectiveDownloadsById = new Map<string, number>();
  const releasesById: Record<string, PluginRelease[]> = {};

  for (const plugin of dataset.plugins) {
    const obsidianEntry = obsidianStats?.[plugin.id];
    const obsidianVal = obsidianEntry?.downloads;
    const snapshotVal = latestExisting?.plugins[plugin.id]?.downloads;
    const baseline =
      typeof obsidianVal === 'number'
        ? obsidianVal
        : typeof snapshotVal === 'number'
        ? snapshotVal
        : 0;
    const ghResult = githubById.get(plugin.id);
    const githubVal = ghResult?.downloads;
    const effective =
      typeof githubVal === 'number' ? Math.max(baseline, githubVal) : baseline;
    effectiveDownloadsById.set(plugin.id, effective);

    if (ghResult?.releases && ghResult.releases.length > 0) {
      releasesById[plugin.id] = ghResult.releases;
    } else if (obsidianEntry) {
      releasesById[plugin.id] = buildFallbackReleasesFromObsidian(plugin, obsidianEntry);
    } else if (dataset.releases?.[plugin.id]) {
      releasesById[plugin.id] = dataset.releases[plugin.id];
    }
  }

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
      const liveGap = computeClientEcosystemGap(dl, sortedDownloads, pluginNamesById);
      nextEcosystem[plugin.id] = {
        ...liveGap,
        nextRankPluginName:
          liveGap.nextRankPluginName ??
          (existingGap && existingGap.rank === liveGap.rank
            ? existingGap.nextRankPluginName
            : null),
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
    nextHistory.push({ ...mergedSnapshot, isLive: true });
  } else if (latestExisting && latestExisting.date === targetDate) {
    nextHistory[nextHistory.length - 1] = mergedSnapshot;
  } else {
    nextHistory.push(mergedSnapshot);
  }

  const existingPortfolio = dataset.portfolioRankEquivalent;
  const nextPortfolioRank = sortedDownloads
    ? (() => {
        const livePortfolio = computeClientEcosystemGap(
          portfolioDownloads,
          sortedDownloads,
          pluginNamesById
        );
        return {
          ...livePortfolio,
          nextRankPluginName:
            livePortfolio.nextRankPluginName ??
            (existingPortfolio && existingPortfolio.rank === livePortfolio.rank
              ? existingPortfolio.nextRankPluginName
              : null),
        };
      })()
    : existingPortfolio;

  const isFullGitHubLive =
    dataset.plugins.length > 0 && githubSuccessCount === dataset.plugins.length;
  const source: LiveSource = isFullGitHubLive ? 'github-live' : 'obsidian-daily';

  const message = isFullGitHubLive
    ? 'Echtzeit-Abgleich über GitHub (manifest.json & main.js)'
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
      releases: releasesById,
    },
  };
}
