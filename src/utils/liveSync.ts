import type { EcosystemGap, HistoryDataset } from '../types/stats';

const LIVE_STATS_URL =
  'https://raw.githubusercontent.com/obsidianmd/obsidian-releases/HEAD/community-plugin-stats.json';

interface RawStatsEntry {
  downloads?: number;
  updated?: number;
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
  signal?: AbortSignal
): Promise<{ dataset: HistoryDataset; syncedAt: string }> {
  const res = await fetch(LIVE_STATS_URL, {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Live-Abgleich fehlgeschlagen (HTTP ${res.status}).`);
  }

  const rawStats = (await res.json()) as Record<string, RawStatsEntry>;
  const sortedDownloads = Object.entries(rawStats)
    .map(([id, entry]) => ({
      id,
      downloads: typeof entry?.downloads === 'number' ? entry.downloads : 0,
    }))
    .sort((a, b) => b.downloads - a.downloads);

  const ranks = new Map<string, number>();
  let currentRank = 1;
  for (let i = 0; i < sortedDownloads.length; i++) {
    if (i > 0 && sortedDownloads[i].downloads < sortedDownloads[i - 1].downloads) {
      currentRank = i + 1;
    }
    ranks.set(sortedDownloads[i].id, currentRank);
  }

  const todayUtc = new Date().toISOString().slice(0, 10);
  const pluginsDay: Record<string, { downloads: number; rank: number | null }> = {};
  const nextEcosystem: Record<string, EcosystemGap> = { ...dataset.ecosystem };
  let portfolioDownloads = 0;

  for (const plugin of dataset.plugins) {
    const liveDownloads = rawStats[plugin.id]?.downloads;
    if (typeof liveDownloads === 'number') {
      portfolioDownloads += liveDownloads;
      pluginsDay[plugin.id] = {
        downloads: liveDownloads,
        rank: ranks.get(plugin.id) ?? null,
      };
      const existingGap = dataset.ecosystem[plugin.id];
      const liveGap = computeClientEcosystemGap(liveDownloads, sortedDownloads);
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
  const latestExisting = nextHistory[nextHistory.length - 1];
  const targetDate = latestExisting && latestExisting.date > todayUtc ? latestExisting.date : todayUtc;

  const mergedSnapshot = {
    date: targetDate,
    totalPlugins: sortedDownloads.length,
    plugins: pluginsDay,
  };

  if (latestExisting && latestExisting.date === targetDate) {
    nextHistory[nextHistory.length - 1] = mergedSnapshot;
  } else {
    nextHistory.push(mergedSnapshot);
  }

  const existingPortfolio = dataset.portfolioRankEquivalent;
  const livePortfolio = computeClientEcosystemGap(portfolioDownloads, sortedDownloads);

  return {
    syncedAt: new Date().toISOString(),
    dataset: {
      ...dataset,
      ecosystem: nextEcosystem,
      portfolioRankEquivalent: {
        ...livePortfolio,
        nextRankPluginName:
          existingPortfolio && existingPortfolio.rank === livePortfolio.rank
            ? existingPortfolio.nextRankPluginName
            : livePortfolio.nextRankPluginName,
      },
      history: nextHistory,
    },
  };
}
