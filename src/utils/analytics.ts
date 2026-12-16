import type {
  DailySeriesPoint,
  DashboardAnalytics,
  HeatmapDay,
  HistoryDataset,
  LaunchSeries,
  MilestoneInfo,
  PortfolioHighlights,
  PortfolioPluginSummary,
  SelectedScope,
  TimeframeKey,
  WeekdayBucket,
} from '../types/stats';
import { parseUtcDate } from './format';

export const TIMEFRAME_OPTIONS: Array<{ key: TimeframeKey; label: string; fullLabel: string; days: number | null }> = [
  { key: '7d', label: '7T', fullLabel: 'Letzte 7 Tage', days: 7 },
  { key: '30d', label: '30T', fullLabel: 'Letzte 30 Tage', days: 30 },
  { key: '90d', label: '90T', fullLabel: 'Letzte 90 Tage', days: 90 },
  { key: '1y', label: '1J', fullLabel: 'Letztes Jahr', days: 365 },
  { key: 'all', label: 'Alle', fullLabel: 'Gesamter Zeitraum', days: null },
];

// Colorblind-safe, restrained editorial palette for multi-plugin comparison
const PLUGIN_COLOR_PALETTE_LIGHT = ['#1f2328', '#00a86b', '#7c3aed', '#d97706', '#0284c7', '#be123c'];
const PLUGIN_COLOR_PALETTE_DARK = ['#f0f6fc', '#22c55e', '#a78bfa', '#f59e0b', '#38bdf8', '#fb7185'];

export function getPluginColor(index: number, isDark: boolean): string {
  const palette = isDark ? PLUGIN_COLOR_PALETTE_DARK : PLUGIN_COLOR_PALETTE_LIGHT;
  return palette[index % palette.length];
}

const MILESTONE_LADDER = [
  25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000,
];

const WEEKDAY_NAMES: Array<{ label: string; shortLabel: string }> = [
  { label: 'Montag', shortLabel: 'Mo' },
  { label: 'Dienstag', shortLabel: 'Di' },
  { label: 'Mittwoch', shortLabel: 'Mi' },
  { label: 'Donnerstag', shortLabel: 'Do' },
  { label: 'Freitag', shortLabel: 'Fr' },
  { label: 'Samstag', shortLabel: 'Sa' },
  { label: 'Sonntag', shortLabel: 'So' },
];

function getMondayFirstWeekday(dateStr: string): number {
  const jsDay = parseUtcDate(dateStr).getUTCDay(); // 0 = Sun, 1 = Mon ...
  return (jsDay + 6) % 7; // 0 = Mon ... 6 = Sun
}

function addDaysUtc(dateStr: string, days: number): string {
  const d = parseUtcDate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function buildDailySeriesForScope(dataset: HistoryDataset, scope: SelectedScope): DailySeriesPoint[] {
  const rawPoints: Array<{
    date: string;
    downloads: number;
    dailyDelta: number;
    rank: number | null;
    totalPlugins: number;
    isLive?: boolean;
  }> = [];

  if (scope === 'all') {
    const prevByPlugin = new Map<string, number>();

    for (const snap of dataset.history) {
      let totalDownloads = 0;
      let totalDelta = 0;

      for (const [pluginId, entry] of Object.entries(snap.plugins)) {
        totalDownloads += entry.downloads;
        const prev = prevByPlugin.get(pluginId);
        const pluginDelta = prev === undefined ? entry.downloads : Math.max(0, entry.downloads - prev);
        totalDelta += pluginDelta;
        prevByPlugin.set(pluginId, entry.downloads);
      }

      rawPoints.push({
        date: snap.date,
        downloads: totalDownloads,
        dailyDelta: totalDelta,
        rank: null,
        totalPlugins: snap.totalPlugins,
        isLive: snap.isLive,
      });
    }
  } else {
    let prevDownloads: number | undefined;
    for (const snap of dataset.history) {
      const entry = snap.plugins[scope];
      if (!entry) continue;
      const delta = prevDownloads === undefined ? entry.downloads : Math.max(0, entry.downloads - prevDownloads);
      prevDownloads = entry.downloads;
      rawPoints.push({
        date: snap.date,
        downloads: entry.downloads,
        dailyDelta: delta,
        rank: entry.rank,
        totalPlugins: snap.totalPlugins,
        isLive: snap.isLive,
      });
    }
  }

  return rawPoints.map((pt, idx) => {
    const windowStart = Math.max(0, idx - 6);
    const slice = rawPoints.slice(windowStart, idx + 1);
    const sum = slice.reduce((acc, item) => acc + item.dailyDelta, 0);
    return {
      ...pt,
      rollingAvg7d: sum / slice.length,
    };
  });
}

function sliceByTimeframe(series: DailySeriesPoint[], timeframe: TimeframeKey): DailySeriesPoint[] {
  if (series.length === 0) return [];
  const option = TIMEFRAME_OPTIONS.find((t) => t.key === timeframe);
  if (!option || option.days === null) return series;

  const latestDate = series[series.length - 1].date;
  const cutoffDate = addDaysUtc(latestDate, -(option.days - 1));
  const filtered = series.filter((pt) => pt.date >= cutoffDate);

  // Always keep at least 2 points when available so a line can be drawn cleanly
  if (filtered.length < 2 && series.length >= 2) {
    return series.slice(-2);
  }
  return filtered;
}

function computeMilestones(fullSeries: DailySeriesPoint[], recentAvgPerDay: number): MilestoneInfo {
  const currentDownloads = fullSeries[fullSeries.length - 1]?.downloads ?? 0;

  const achieved: Array<{ value: number; date: string }> = [];
  for (const milestone of MILESTONE_LADDER) {
    if (milestone <= currentDownloads) {
      const hit = fullSeries.find((pt) => pt.downloads >= milestone);
      if (hit) {
        achieved.push({ value: milestone, date: hit.date });
      }
    }
  }

  const nextMilestone =
    MILESTONE_LADDER.find((m) => m > currentDownloads) ?? Math.ceil((currentDownloads + 1) / 100000) * 100000;
  const previousMilestone =
    [...MILESTONE_LADDER].reverse().find((m) => m <= currentDownloads) ?? 0;

  const progressPct = Math.min(100, Math.max(0, (currentDownloads / Math.max(1, nextMilestone)) * 100));
  const remaining = Math.max(0, nextMilestone - currentDownloads);

  let estimatedDaysLeft: number | null = null;
  let estimatedDate: string | null = null;

  if (recentAvgPerDay > 0.05 && remaining > 0) {
    estimatedDaysLeft = Math.max(1, Math.ceil(remaining / recentAvgPerDay));
    if (estimatedDaysLeft <= 3650) {
      const latestDate = fullSeries[fullSeries.length - 1]?.date ?? new Date().toISOString().slice(0, 10);
      estimatedDate = addDaysUtc(latestDate, estimatedDaysLeft);
    }
  }

  return {
    currentDownloads,
    previousMilestone,
    nextMilestone,
    progressPct,
    remaining,
    estimatedDate,
    estimatedDaysLeft,
    achieved,
  };
}

function computeHeatmap(fullSeries: DailySeriesPoint[]): HeatmapDay[] {
  if (fullSeries.length === 0) return [];

  const byDate = new Map(fullSeries.map((pt) => [pt.date, pt]));
  const firstDate = fullSeries[0].date;
  const lastDate = fullSeries[fullSeries.length - 1].date;

  // Pad start back to Monday of the first real week and end forward to Sunday of the last week
  const startWeekday = getMondayFirstWeekday(firstDate);
  const endWeekday = getMondayFirstWeekday(lastDate);

  const gridStart = addDaysUtc(firstDate, -startWeekday);
  const gridEnd = addDaysUtc(lastDate, 6 - endWeekday);

  const nonZeroDeltas = fullSeries
    .map((pt) => pt.dailyDelta)
    .filter((d) => d > 0)
    .sort((a, b) => a - b);

  const q25 = nonZeroDeltas[Math.floor(nonZeroDeltas.length * 0.25)] ?? 1;
  const q55 = nonZeroDeltas[Math.floor(nonZeroDeltas.length * 0.55)] ?? 3;
  const q85 = nonZeroDeltas[Math.floor(nonZeroDeltas.length * 0.85)] ?? 8;

  const days: HeatmapDay[] = [];
  let cursor = gridStart;

  while (cursor <= gridEnd) {
    const pt = byDate.get(cursor);
    const inScope = cursor >= firstDate && cursor <= lastDate;
    const delta = pt?.dailyDelta ?? 0;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (inScope && delta > 0) {
      if (delta >= q85 && delta > q55) level = 4;
      else if (delta >= q55 && delta > q25) level = 3;
      else if (delta > q25) level = 2;
      else level = 1;
    }

    days.push({
      date: cursor,
      delta,
      cumulative: pt?.downloads ?? 0,
      level,
      weekdayIndex: getMondayFirstWeekday(cursor),
      inScope,
    });

    cursor = addDaysUtc(cursor, 1);
  }

  return days;
}

function computeWeekdays(fullSeries: DailySeriesPoint[]): WeekdayBucket[] {
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);

  for (const pt of fullSeries) {
    const idx = getMondayFirstWeekday(pt.date);
    sums[idx] += pt.dailyDelta;
    counts[idx] += 1;
  }

  const averages = sums.map((sum, idx) => (counts[idx] > 0 ? sum / counts[idx] : 0));
  const maxAvg = Math.max(...averages, 0);

  return WEEKDAY_NAMES.map((name, idx) => ({
    weekdayIndex: idx,
    label: name.label,
    shortLabel: name.shortLabel,
    averageDownloads: averages[idx],
    totalDownloads: sums[idx],
    sampleDays: counts[idx],
    isPeak: maxAvg > 0 && averages[idx] === maxAvg,
  }));
}

export function computeDashboardAnalytics(
  dataset: HistoryDataset,
  scope: SelectedScope,
  timeframe: TimeframeKey,
  isDark: boolean
): DashboardAnalytics {
  const activePlugin = scope === 'all' ? null : dataset.plugins.find((p) => p.id === scope) ?? null;
  const effectiveScope: SelectedScope = activePlugin ? activePlugin.id : 'all';

  const fullSeries = buildDailySeriesForScope(dataset, effectiveScope);
  const filteredSeries = sliceByTimeframe(fullSeries, timeframe);

  const currentDownloads = fullSeries[fullSeries.length - 1]?.downloads ?? 0;
  const hasLiveIntraday = Boolean(fullSeries[fullSeries.length - 1]?.isLive);
  const last24hDelta = fullSeries[fullSeries.length - 1]?.dailyDelta ?? 0;
  const prevDayDownloads =
    fullSeries.length >= 2 ? fullSeries[fullSeries.length - 2].downloads : 0;
  const last24hGrowthPct =
    prevDayDownloads > 0 ? (last24hDelta / prevDayDownloads) * 100 : null;

  // Baseline for period delta: point immediately BEFORE filteredSeries[0], if available
  const firstFilteredIdx =
    filteredSeries.length > 0 ? fullSeries.indexOf(filteredSeries[0]) : -1;
  const periodStartDownloads =
    timeframe === 'all'
      ? 0
      : firstFilteredIdx > 0
      ? fullSeries[firstFilteredIdx - 1].downloads
      : filteredSeries[0]?.downloads ?? 0;

  const periodDelta =
    timeframe === 'all'
      ? currentDownloads
      : Math.max(0, currentDownloads - periodStartDownloads);

  const periodGrowthPct =
    timeframe === 'all'
      ? null
      : periodStartDownloads > 0
      ? ((currentDownloads - periodStartDownloads) / periodStartDownloads) * 100
      : null;

  const activePeriodDays = Math.max(1, filteredSeries.length);
  const avgPerDayPeriod =
    filteredSeries.reduce((acc, pt) => acc + pt.dailyDelta, 0) / activePeriodDays;

  const completedSeries = fullSeries.filter((pt) => !pt.isLive);
  const last30 = completedSeries.slice(-30);
  const avgPerDay30d =
    last30.length > 0
      ? last30.reduce((acc, pt) => acc + pt.dailyDelta, 0) / last30.length
      : 0;

  // Pace based on recent 14 completed days (falls back to 30d) for a steady "alle X Std. Y Min." insight
  const recentWindow = completedSeries.slice(-14);
  const recentAvg =
    recentWindow.length > 0
      ? recentWindow.reduce((acc, pt) => acc + pt.dailyDelta, 0) / recentWindow.length
      : avgPerDay30d;
  const effectivePaceRate = recentAvg > 0 ? recentAvg : avgPerDay30d;
  const paceMinutesPerDownload = effectivePaceRate > 0 ? (24 * 60) / effectivePaceRate : null;

  // Current streak of consecutive days with >= 1 download
  let currentStreakDays = 0;
  for (let i = fullSeries.length - 1; i >= 0; i--) {
    if (fullSeries[i].dailyDelta > 0) {
      currentStreakDays++;
    } else {
      break;
    }
  }

  // Best day & best rolling 7-day week across the selected timeframe
  const searchSeries = filteredSeries.length > 0 ? filteredSeries : fullSeries;
  let bestDay: { date: string; delta: number } | null = null;
  for (const pt of searchSeries) {
    if (!bestDay || pt.dailyDelta > bestDay.delta) {
      bestDay = { date: pt.date, delta: pt.dailyDelta };
    }
  }

  let bestWeek: { startDate: string; endDate: string; total: number } | null = null;
  if (fullSeries.length >= 7) {
    for (let i = 6; i < fullSeries.length; i++) {
      const windowSlice = fullSeries.slice(i - 6, i + 1);
      const total = windowSlice.reduce((acc, item) => acc + item.dailyDelta, 0);
      if (!bestWeek || total > bestWeek.total) {
        bestWeek = {
          startDate: windowSlice[0].date,
          endDate: windowSlice[windowSlice.length - 1].date,
          total,
        };
      }
    }
  }

  // 7-day momentum: last 7 completed days vs prior 7 completed days (apples-to-apples)
  let momentum = { last7d: 0, prev7d: 0, changePct: null as number | null, available: false };
  if (completedSeries.length >= 14) {
    const last7d = completedSeries.slice(-7).reduce((acc, p) => acc + p.dailyDelta, 0);
    const prev7d = completedSeries.slice(-14, -7).reduce((acc, p) => acc + p.dailyDelta, 0);
    const changePct = prev7d > 0 ? ((last7d - prev7d) / prev7d) * 100 : null;
    momentum = { last7d, prev7d, changePct, available: true };
  } else if (completedSeries.length > 0) {
    const last7d = completedSeries.slice(-7).reduce((acc, p) => acc + p.dailyDelta, 0);
    momentum = { last7d, prev7d: 0, changePct: null, available: false };
  }

  // Ecosystem gap & rank history
  const ecosystem =
    effectiveScope === 'all'
      ? dataset.portfolioRankEquivalent
      : dataset.ecosystem[effectiveScope] ?? null;

  const rankHistory = fullSeries
    .filter((pt): pt is DailySeriesPoint & { rank: number } => typeof pt.rank === 'number')
    .map((pt) => ({
      date: pt.date,
      rank: pt.rank,
      totalPlugins: pt.totalPlugins,
    }));

  const rankChangeSinceStart =
    rankHistory.length >= 2
      ? rankHistory[0].rank - rankHistory[rankHistory.length - 1].rank
      : null;

  const milestones = computeMilestones(fullSeries, avgPerDay30d > 0 ? avgPerDay30d : avgPerDayPeriod);

  // Portfolio summary per plugin
  const totalPortfolioCurrent = dataset.plugins.reduce((sum, p) => {
    const lastSnap = dataset.history[dataset.history.length - 1];
    return sum + (lastSnap?.plugins[p.id]?.downloads ?? 0);
  }, 0);

  const portfolioSummary: PortfolioPluginSummary[] = dataset.plugins.map((meta, idx) => {
    const pSeries = buildDailySeriesForScope(dataset, meta.id);
    const pFiltered = sliceByTimeframe(pSeries, timeframe);
    const pCurrent = pSeries[pSeries.length - 1]?.downloads ?? 0;

    const pFirstIdx = pSeries.findIndex((pt) => pt.date === pFiltered[0]?.date);
    const pStart =
      timeframe === 'all'
        ? 0
        : pFirstIdx > 0
        ? pSeries[pFirstIdx - 1].downloads
        : pFiltered[0]?.downloads ?? 0;

    const pDelta = timeframe === 'all' ? pCurrent : Math.max(0, pCurrent - pStart);
    const pGrowth =
      timeframe === 'all'
        ? null
        : pStart > 0
        ? ((pCurrent - pStart) / pStart) * 100
        : null;

    const pLast30 = pSeries.slice(-30);
    const pAvg30 =
      pLast30.length > 0
        ? pLast30.reduce((acc, pt) => acc + pt.dailyDelta, 0) / pLast30.length
        : 0;
    const pLast24hDelta = pSeries[pSeries.length - 1]?.dailyDelta ?? 0;
    const pPrevDayDownloads =
      pSeries.length >= 2 ? pSeries[pSeries.length - 2].downloads : 0;
    const pLast24hGrowthPct =
      pPrevDayDownloads > 0 ? (pLast24hDelta / pPrevDayDownloads) * 100 : null;
    const pLast7dDelta = pSeries.slice(-7).reduce((acc, pt) => acc + pt.dailyDelta, 0);

    const pRanks = pSeries.map((pt) => pt.rank).filter((r): r is number => typeof r === 'number');
    const eco = dataset.ecosystem[meta.id];

    return {
      meta,
      color: getPluginColor(idx, isDark),
      currentDownloads: pCurrent,
      sharePct: totalPortfolioCurrent > 0 ? (pCurrent / totalPortfolioCurrent) * 100 : 0,
      last24hDelta: pLast24hDelta,
      last24hGrowthPct: pLast24hGrowthPct,
      last7dDelta: pLast7dDelta,
      periodDelta: pDelta,
      periodGrowthPct: pGrowth,
      avgPerDay30d: pAvg30,
      rank: eco?.rank ?? pRanks[pRanks.length - 1] ?? null,
      rankChangeSinceStart: pRanks.length >= 2 ? pRanks[0] - pRanks[pRanks.length - 1] : null,
      percentile: eco?.percentile ?? null,
      sparkline: pSeries.slice(-30).map((pt) => pt.downloads),
    };
  });

  // Real cross-plugin highlights for the portfolio overview
  const totalWeekAcrossPlugins = portfolioSummary.reduce((sum, p) => sum + p.last7dDelta, 0);
  const topMover = [...portfolioSummary].sort((a, b) => b.last7dDelta - a.last7dDelta)[0];
  const fastest = [...portfolioSummary].sort((a, b) => b.avgPerDay30d - a.avgPerDay30d)[0];
  const bestRankedPlugin = [...portfolioSummary]
    .filter((p) => p.rank !== null)
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))[0];
  const biggestClimber = [...portfolioSummary]
    .filter((p) => p.rankChangeSinceStart !== null && p.rankChangeSinceStart > 0)
    .sort((a, b) => (b.rankChangeSinceStart ?? 0) - (a.rankChangeSinceStart ?? 0))[0];

  const portfolioHighlights: PortfolioHighlights = {
    topMover7d: topMover
      ? {
          pluginId: topMover.meta.id,
          name: topMover.meta.name,
          color: topMover.color,
          delta7d: topMover.last7dDelta,
          shareOfWeekPct:
            totalWeekAcrossPlugins > 0 ? (topMover.last7dDelta / totalWeekAcrossPlugins) * 100 : 0,
        }
      : null,
    fastestPace: fastest
      ? {
          pluginId: fastest.meta.id,
          name: fastest.meta.name,
          color: fastest.color,
          avgPerDay30d: fastest.avgPerDay30d,
          firstSeen: fastest.meta.firstSeen,
        }
      : null,
    bestRanked:
      bestRankedPlugin && bestRankedPlugin.rank !== null
        ? {
            pluginId: bestRankedPlugin.meta.id,
            name: bestRankedPlugin.meta.name,
            color: bestRankedPlugin.color,
            rank: bestRankedPlugin.rank,
            percentile: bestRankedPlugin.percentile,
          }
        : null,
    biggestRankClimb:
      biggestClimber && biggestClimber.rankChangeSinceStart !== null
        ? {
            pluginId: biggestClimber.meta.id,
            name: biggestClimber.meta.name,
            color: biggestClimber.color,
            rankGain: biggestClimber.rankChangeSinceStart,
            firstSeen: biggestClimber.meta.firstSeen,
          }
        : null,
  };

  // Launch comparison normalized to Day 0
  const launchSeries: LaunchSeries[] = dataset.plugins.map((meta, idx) => {
    const pSeries = buildDailySeriesForScope(dataset, meta.id);
    return {
      pluginId: meta.id,
      name: meta.name,
      color: getPluginColor(idx, isDark),
      firstSeen: meta.firstSeen,
      currentDownloads: pSeries[pSeries.length - 1]?.downloads ?? 0,
      points: pSeries.map((pt, dayIndex) => ({
        dayIndex,
        date: pt.date,
        downloads: pt.downloads,
      })),
    };
  });

  const timeframeLabel =
    TIMEFRAME_OPTIONS.find((t) => t.key === timeframe)?.fullLabel ?? 'Gesamter Zeitraum';

  return {
    scope: effectiveScope,
    activePlugin,
    timeframe,
    timeframeLabel,
    fullSeries,
    filteredSeries,
    currentDownloads,
    last24hDelta,
    last24hGrowthPct,
    hasLiveIntraday,
    periodStartDownloads,
    periodDelta,
    periodGrowthPct,
    avgPerDayPeriod,
    avgPerDay30d,
    paceMinutesPerDownload,
    currentStreakDays,
    bestDay,
    bestWeek,
    momentum,
    ecosystem,
    portfolioHighlights,
    rankChangeSinceStart,
    rankHistory,
    milestones,
    portfolioSummary,
    launchSeries,
    heatmapDays: computeHeatmap(fullSeries),
    weekdays: computeWeekdays(fullSeries),
    activeDaysCount: fullSeries.length,
  };
}
