import type {
  AggregatedDeltaBucket,
  DailyGranularity,
  DailySeriesPoint,
  DashboardAnalytics,
  ForecastProjection,
  HeatmapDay,
  HistoryDataset,
  LaunchSeries,
  MilestoneInfo,
  PluginRelease,
  PluginSplitSeries,
  PortfolioHighlights,
  PortfolioPluginSummary,
  SelectedScope,
  TimeframeKey,
  WeekdayBucket,
} from '../types/stats';
import {
  formatDateShort,
  formatMonthShort,
  formatMonthYear,
  formatWeekdayDate,
  parseUtcDate,
} from './format';

export const TIMEFRAME_OPTIONS: Array<{
  key: TimeframeKey;
  label: string;
  fullLabel: string;
  days: number | null;
}> = [
  { key: '7d', label: '7T', fullLabel: 'Letzte 7 Tage', days: 7 },
  { key: '30d', label: '30T', fullLabel: 'Letzte 30 Tage', days: 30 },
  { key: '90d', label: '90T', fullLabel: 'Letzte 90 Tage', days: 90 },
  { key: '1y', label: '1J', fullLabel: 'Letztes Jahr', days: 365 },
  { key: 'all', label: 'Alle', fullLabel: 'Gesamter Zeitraum', days: null },
];

// OKLCH-harmonized banner colors per plugin (balanced medium chroma & uniform visual weight)
const PLUGIN_BANNER_COLORS: Record<string, { light: string; dark: string }> = {
  notemoji: { light: '#be6197', dark: '#e88bbf' }, // Notemoji banner pink
  cloudboard: { light: '#2f9aba', dark: '#5bc0e2' }, // Cloudboard banner sky blue
  mediahide: { light: '#bf5b5d', dark: '#e5807f' }, // Mediahide banner brick red
  tidytasks: { light: '#70943a', dark: '#94ba60' }, // TidyTasks banner leaf green
  tidylinks: { light: '#b58724', dark: '#deaf56' }, // TidyLinks banner honey gold
};

// Harmonized fallback palette in the exact same medium-chroma style for future auto-discovered plugins
const FALLBACK_PALETTE_LIGHT = ['#3b938c', '#6375b8', '#b87642', '#8f648e', '#5a8f6f'];
const FALLBACK_PALETTE_DARK = ['#68bdb6', '#8ea0e2', '#df9d6a', '#bc90bb', '#82ba97'];

export function getPluginColor(pluginId: string, index: number, isDark: boolean): string {
  const mapped = PLUGIN_BANNER_COLORS[pluginId.toLowerCase()];
  if (mapped) {
    return isDark ? mapped.dark : mapped.light;
  }
  const fallback = isDark ? FALLBACK_PALETTE_DARK : FALLBACK_PALETTE_LIGHT;
  return fallback[index % fallback.length];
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

function getIsoWeekInfo(dateStr: string): { weekKey: string; weekNumber: number; mondayDate: string } {
  const mondayOffset = getMondayFirstWeekday(dateStr);
  const mondayDate = addDaysUtc(dateStr, -mondayOffset);

  const d = parseUtcDate(dateStr);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const isoYear = d.getUTCFullYear();
  return {
    weekKey: `${isoYear}-W${String(weekNumber).padStart(2, '0')}`,
    weekNumber,
    mondayDate,
  };
}

function isLastDayOfMonth(dateStr: string): boolean {
  const next = addDaysUtc(dateStr, 1);
  return next.slice(0, 7) !== dateStr.slice(0, 7);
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

  const completedDeltas: number[] = [];
  return rawPoints.map((pt) => {
    if (!pt.isLive) {
      completedDeltas.push(pt.dailyDelta);
    }
    const recent = completedDeltas.slice(-7);
    const sum = recent.reduce((acc, v) => acc + v, 0);
    return {
      ...pt,
      rollingAvg7d: recent.length > 0 ? sum / recent.length : pt.dailyDelta,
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

function computeForecast(
  filteredSeries: DailySeriesPoint[],
  milestones: MilestoneInfo,
  dailyRate: number
): ForecastProjection | null {
  if (filteredSeries.length < 2 || dailyRate < 0.15) return null;

  const latest = filteredSeries[filteredSeries.length - 1];
  const maxBalancedHorizon = Math.min(90, Math.max(21, Math.round(filteredSeries.length * 0.55)));

  if (
    milestones.estimatedDate &&
    milestones.estimatedDaysLeft !== null &&
    milestones.estimatedDaysLeft <= maxBalancedHorizon
  ) {
    return {
      reachesMilestone: true,
      targetDownloads: milestones.nextMilestone,
      milestoneValue: milestones.nextMilestone,
      estimatedDate: milestones.estimatedDate,
      estimatedDaysLeft: milestones.estimatedDaysLeft,
      dailyRate,
      points: [
        { date: latest.date, downloads: latest.downloads },
        { date: milestones.estimatedDate, downloads: milestones.nextMilestone },
      ],
    };
  }

  const horizonDays = Math.min(30, Math.max(10, Math.round(filteredSeries.length * 0.32)));
  const targetDate = addDaysUtc(latest.date, horizonDays);
  const targetDownloads = Math.round(latest.downloads + dailyRate * horizonDays);

  return {
    reachesMilestone: false,
    targetDownloads,
    milestoneValue: milestones.nextMilestone,
    estimatedDate: targetDate,
    estimatedDaysLeft: horizonDays,
    dailyRate,
    points: [
      { date: latest.date, downloads: latest.downloads },
      { date: targetDate, downloads: targetDownloads },
    ],
  };
}

function computeHeatmap(
  completedSeries: DailySeriesPoint[],
  liveIntradayPoint: DailySeriesPoint | null,
  releasesByDate: Map<string, PluginRelease[]>
): HeatmapDay[] {
  if (completedSeries.length === 0) return [];

  const byDate = new Map(completedSeries.map((pt) => [pt.date, pt]));
  const firstDate = completedSeries[0].date;
  const lastDate = completedSeries[completedSeries.length - 1].date;

  const startWeekday = getMondayFirstWeekday(firstDate);
  const endWeekday = getMondayFirstWeekday(lastDate);

  const gridStart = addDaysUtc(firstDate, -startWeekday);
  const gridEnd = addDaysUtc(lastDate, 6 - endWeekday);

  const nonZeroDeltas = completedSeries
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
    const liveExtraDelta =
      liveIntradayPoint && liveIntradayPoint.date === cursor && liveIntradayPoint.dailyDelta > 0
        ? liveIntradayPoint.dailyDelta
        : undefined;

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
      liveExtraDelta,
      cumulative: pt?.downloads ?? 0,
      level,
      weekdayIndex: getMondayFirstWeekday(cursor),
      inScope,
      releases: releasesByDate.get(cursor) ?? [],
    });

    cursor = addDaysUtc(cursor, 1);
  }

  return days;
}

function computeWeekdays(completedSeries: DailySeriesPoint[]): WeekdayBucket[] {
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);

  for (const pt of completedSeries) {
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

export function buildAggregatedDeltaBuckets(
  analytics: DashboardAnalytics,
  granularity: DailyGranularity
): AggregatedDeltaBucket[] {
  const { filteredSeries, splitSeries, releasesInScope, scope } = analytics;
  if (filteredSeries.length === 0) return [];

  const pluginMetaList = splitSeries.map((s) => ({
    pluginId: s.pluginId,
    name: s.name,
    color: s.color,
  }));

  const pluginDeltaLookup = new Map<string, Map<string, number>>();
  for (const s of splitSeries) {
    for (const pt of s.points) {
      const pointKey = `${pt.date}|${pt.isLive ? '1' : '0'}`;
      let map = pluginDeltaLookup.get(pointKey);
      if (!map) {
        map = new Map<string, number>();
        pluginDeltaLookup.set(pointKey, map);
      }
      map.set(s.pluginId, pt.dailyDelta);
    }
  }

  const releasesByDate = new Map<string, PluginRelease[]>();
  for (const rel of releasesInScope) {
    if (!rel.publishedDate) continue;
    const list = releasesByDate.get(rel.publishedDate);
    if (list) list.push(rel);
    else releasesByDate.set(rel.publishedDate, [rel]);
  }

  if (granularity === 'day') {
    return filteredSeries.map((pt, idx) => {
      const pointKey = `${pt.date}|${pt.isLive ? '1' : '0'}`;
      const pMap = pluginDeltaLookup.get(pointKey);
      const byPlugin =
        scope === 'all'
          ? pluginMetaList.map((pm) => ({
              ...pm,
              delta: pMap?.get(pm.pluginId) ?? 0,
            }))
          : [];

      return {
        key: `${pt.date}-${idx}`,
        label: pt.isLive ? 'Heute' : formatDateShort(pt.date),
        fullLabel: pt.isLive ? 'Heute (live · seit ca. 01:15 Uhr)' : formatWeekdayDate(pt.date),
        startDate: pt.date,
        endDate: pt.date,
        delta: pt.dailyDelta,
        cumulativeEnd: pt.downloads,
        rollingAvg: pt.rollingAvg7d,
        isLive: pt.isLive,
        isPartial: Boolean(pt.isLive),
        byPlugin,
        releases: pt.isLive ? [] : (releasesByDate.get(pt.date) ?? []),
      };
    });
  }

  const groups = new Map<
    string,
    {
      key: string;
      label: string;
      startDate: string;
      endDate: string;
      delta: number;
      cumulativeEnd: number;
      hasLive: boolean;
      byPluginMap: Map<string, number>;
      releasesMap: Map<string, PluginRelease>;
      weekNumber?: number;
      mondayDate?: string;
    }
  >();

  for (const pt of filteredSeries) {
    let key: string;
    let label: string;
    let weekNumber: number | undefined;
    let mondayDate: string | undefined;

    if (granularity === 'week') {
      const info = getIsoWeekInfo(pt.date);
      key = info.weekKey;
      label = `KW ${info.weekNumber}`;
      weekNumber = info.weekNumber;
      mondayDate = info.mondayDate;
    } else {
      key = pt.date.slice(0, 7);
      label = formatMonthShort(`${key}-01`);
    }

    let bucket = groups.get(key);
    if (!bucket) {
      bucket = {
        key,
        label,
        startDate: pt.date,
        endDate: pt.date,
        delta: 0,
        cumulativeEnd: pt.downloads,
        hasLive: false,
        byPluginMap: new Map<string, number>(),
        releasesMap: new Map<string, PluginRelease>(),
        weekNumber,
        mondayDate,
      };
      groups.set(key, bucket);
    }

    bucket.endDate = pt.date;
    bucket.delta += pt.dailyDelta;
    bucket.cumulativeEnd = pt.downloads;
    if (pt.isLive) bucket.hasLive = true;

    const pointKey = `${pt.date}|${pt.isLive ? '1' : '0'}`;
    const pMap = pluginDeltaLookup.get(pointKey);
    if (pMap) {
      for (const [pluginId, val] of pMap.entries()) {
        bucket.byPluginMap.set(pluginId, (bucket.byPluginMap.get(pluginId) ?? 0) + val);
      }
    }

    const dayReleases = releasesByDate.get(pt.date);
    if (dayReleases) {
      for (const rel of dayReleases) {
        bucket.releasesMap.set(`${rel.pluginId}:${rel.tag}`, rel);
      }
    }
  }

  const ordered = Array.from(groups.values());
  return ordered.map((g, idx) => {
    const windowSlice = ordered.slice(Math.max(0, idx - 2), idx + 1);
    const rollingAvg =
      windowSlice.reduce((acc, item) => acc + item.delta, 0) / windowSlice.length;

    const isLast = idx === ordered.length - 1;
    let isPartial = false;
    if (isLast) {
      if (granularity === 'week' && g.mondayDate) {
        const sunday = addDaysUtc(g.mondayDate, 6);
        isPartial = g.endDate < sunday || g.hasLive;
      } else if (granularity === 'month') {
        isPartial = !isLastDayOfMonth(g.endDate) || g.hasLive;
      }
    }

    const fullLabel =
      granularity === 'week'
        ? `KW ${g.weekNumber} (${formatDateShort(g.startDate)} – ${formatDateShort(g.endDate)})${
            isPartial ? ' · laufend' : ''
          }`
        : `${formatMonthYear(`${g.key}-01`)}${isPartial ? ' · laufend' : ''}`;

    return {
      key: g.key,
      label: g.label,
      fullLabel,
      startDate: g.startDate,
      endDate: g.endDate,
      delta: g.delta,
      cumulativeEnd: g.cumulativeEnd,
      rollingAvg,
      isLive: g.hasLive,
      isPartial,
      byPlugin:
        scope === 'all'
          ? pluginMetaList.map((pm) => ({
              ...pm,
              delta: g.byPluginMap.get(pm.pluginId) ?? 0,
            }))
          : [],
      releases: Array.from(g.releasesMap.values()),
    };
  });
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
  const completedSeries = fullSeries.filter((pt) => !pt.isLive);
  const liveIntradayPoint = fullSeries.find((pt) => pt.isLive) ?? null;
  const filteredSeries = sliceByTimeframe(fullSeries, timeframe);
  const filteredCompleted = filteredSeries.filter((pt) => !pt.isLive);

  const currentDownloads = fullSeries[fullSeries.length - 1]?.downloads ?? 0;
  const hasLiveIntraday = Boolean(liveIntradayPoint);
  const last24hDelta = fullSeries[fullSeries.length - 1]?.dailyDelta ?? 0;
  const prevDayDownloads =
    fullSeries.length >= 2 ? fullSeries[fullSeries.length - 2].downloads : 0;
  const last24hGrowthPct =
    prevDayDownloads > 0 ? (last24hDelta / prevDayDownloads) * 100 : null;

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

  const periodBase = filteredCompleted.length > 0 ? filteredCompleted : filteredSeries;
  const avgPerDayPeriod =
    periodBase.length > 0
      ? periodBase.reduce((acc, pt) => acc + pt.dailyDelta, 0) / periodBase.length
      : 0;

  const last30 = completedSeries.slice(-30);
  const avgPerDay30d =
    last30.length > 0
      ? last30.reduce((acc, pt) => acc + pt.dailyDelta, 0) / last30.length
      : 0;

  const recentWindow = completedSeries.slice(-14);
  const recentAvg =
    recentWindow.length > 0
      ? recentWindow.reduce((acc, pt) => acc + pt.dailyDelta, 0) / recentWindow.length
      : avgPerDay30d;
  const effectivePaceRate = recentAvg > 0 ? recentAvg : avgPerDay30d;
  const paceMinutesPerDownload = effectivePaceRate > 0 ? (24 * 60) / effectivePaceRate : null;

  const deltaByUniqueDate = new Map<string, number>();
  for (const pt of fullSeries) {
    deltaByUniqueDate.set(pt.date, (deltaByUniqueDate.get(pt.date) ?? 0) + pt.dailyDelta);
  }
  const uniqueDatesAsc = Array.from(deltaByUniqueDate.entries());
  let currentStreakDays = 0;
  for (let i = uniqueDatesAsc.length - 1; i >= 0; i--) {
    if (uniqueDatesAsc[i][1] > 0) {
      currentStreakDays++;
    } else {
      break;
    }
  }

  const searchSeries = filteredSeries.length > 0 ? filteredSeries : fullSeries;
  let bestDay: { date: string; delta: number; isLive?: boolean } | null = null;
  for (const pt of searchSeries) {
    if (!bestDay || pt.dailyDelta > bestDay.delta) {
      bestDay = { date: pt.date, delta: pt.dailyDelta, isLive: pt.isLive };
    }
  }

  let bestWeek: { startDate: string; endDate: string; total: number } | null = null;
  if (completedSeries.length >= 7) {
    for (let i = 6; i < completedSeries.length; i++) {
      const windowSlice = completedSeries.slice(i - 6, i + 1);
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

  const allReleasesMap = dataset.releases ?? {};
  const activePluginReleases: PluginRelease[] = activePlugin
    ? allReleasesMap[activePlugin.id] ?? []
    : [];
  const releasesInScope: PluginRelease[] = activePlugin
    ? activePluginReleases
    : dataset.plugins.flatMap((p) => allReleasesMap[p.id] ?? []);

  const releasesByDate = new Map<string, PluginRelease[]>();
  for (const rel of releasesInScope) {
    if (!rel.publishedDate) continue;
    const list = releasesByDate.get(rel.publishedDate);
    if (list) list.push(rel);
    else releasesByDate.set(rel.publishedDate, [rel]);
  }

  const ecosystem =
    effectiveScope === 'all'
      ? dataset.portfolioRankEquivalent
      : dataset.ecosystem[effectiveScope] ?? null;

  const rankByDate = new Map<string, { date: string; rank: number; totalPlugins: number }>();
  for (const pt of fullSeries) {
    if (typeof pt.rank === 'number') {
      rankByDate.set(pt.date, {
        date: pt.date,
        rank: pt.rank,
        totalPlugins: pt.totalPlugins,
      });
    }
  }
  const rankHistory = Array.from(rankByDate.values());

  const rankChangeSinceStart =
    rankHistory.length >= 2
      ? rankHistory[0].rank - rankHistory[rankHistory.length - 1].rank
      : null;

  const forecastRate = avgPerDay30d > 0 ? avgPerDay30d : avgPerDayPeriod;
  const milestones = computeMilestones(fullSeries, forecastRate);
  const forecast = computeForecast(filteredSeries, milestones, forecastRate);

  const totalPortfolioCurrent = dataset.plugins.reduce((sum, p) => {
    const lastSnap = dataset.history[dataset.history.length - 1];
    return sum + (lastSnap?.plugins[p.id]?.downloads ?? 0);
  }, 0);

  const perPluginSeriesMap = new Map<string, DailySeriesPoint[]>();
  for (const meta of dataset.plugins) {
    perPluginSeriesMap.set(meta.id, buildDailySeriesForScope(dataset, meta.id));
  }

  const portfolioSummary: PortfolioPluginSummary[] = dataset.plugins.map((meta, idx) => {
    const pSeries = perPluginSeriesMap.get(meta.id) ?? [];
    const pCompleted = pSeries.filter((pt) => !pt.isLive);
    const pFiltered = sliceByTimeframe(pSeries, timeframe);
    const pCurrent = pSeries[pSeries.length - 1]?.downloads ?? 0;

    const pFirstIdx = pFiltered.length > 0 ? pSeries.indexOf(pFiltered[0]) : -1;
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

    const pLast30 = pCompleted.slice(-30);
    const pAvg30 =
      pLast30.length > 0
        ? pLast30.reduce((acc, pt) => acc + pt.dailyDelta, 0) / pLast30.length
        : 0;

    const pLast24hDelta = pSeries[pSeries.length - 1]?.dailyDelta ?? 0;
    const pPrevDayDownloads =
      pSeries.length >= 2 ? pSeries[pSeries.length - 2].downloads : 0;
    const pLast24hGrowthPct =
      pPrevDayDownloads > 0 ? (pLast24hDelta / pPrevDayDownloads) * 100 : null;

    const pLast7dDelta = pCompleted.slice(-7).reduce((acc, pt) => acc + pt.dailyDelta, 0);

    const pRanks = pSeries.map((pt) => pt.rank).filter((r): r is number => typeof r === 'number');
    const eco = dataset.ecosystem[meta.id];
    const pluginReleases = allReleasesMap[meta.id] ?? [];

    const sparklineBase = pCompleted.slice(-30).map((pt) => pt.downloads);
    const pLivePt = pSeries.find((pt) => pt.isLive);
    if (pLivePt && sparklineBase.length > 0) {
      sparklineBase[sparklineBase.length - 1] = pLivePt.downloads;
    }

    return {
      meta,
      color: getPluginColor(meta.id, idx, isDark),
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
      sparkline: sparklineBase,
      latestReleaseTag: pluginReleases[0]?.tag ?? null,
    };
  });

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

  const splitSeries: PluginSplitSeries[] = dataset.plugins.map((meta, idx) => {
    const pSeries = perPluginSeriesMap.get(meta.id) ?? [];
    const lookup = new Map<string, DailySeriesPoint>();
    for (const pt of pSeries) {
      lookup.set(`${pt.date}|${pt.isLive ? '1' : '0'}`, pt);
    }

    return {
      pluginId: meta.id,
      name: meta.name,
      color: getPluginColor(meta.id, idx, isDark),
      points: filteredSeries.map((refPt) => {
        const match = lookup.get(`${refPt.date}|${refPt.isLive ? '1' : '0'}`);
        return {
          date: refPt.date,
          downloads: match?.downloads ?? 0,
          dailyDelta: match?.dailyDelta ?? 0,
          isLive: refPt.isLive,
        };
      }),
    };
  });

  const launchSeries: LaunchSeries[] = dataset.plugins.map((meta, idx) => {
    const pSeries = perPluginSeriesMap.get(meta.id) ?? [];
    const pCompleted = pSeries.filter((pt) => !pt.isLive);
    const pLivePt = pSeries.find((pt) => pt.isLive);

    const points = pCompleted.map((pt, dayIndex) => ({
      dayIndex,
      date: pt.date,
      downloads: pt.downloads,
    }));

    if (pLivePt && points.length > 0) {
      points[points.length - 1] = {
        ...points[points.length - 1],
        downloads: pLivePt.downloads,
      };
    }

    return {
      pluginId: meta.id,
      name: meta.name,
      color: getPluginColor(meta.id, idx, isDark),
      firstSeen: meta.firstSeen,
      currentDownloads: pSeries[pSeries.length - 1]?.downloads ?? 0,
      points,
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
    completedSeries,
    filteredSeries,
    splitSeries,
    releasesInScope,
    activePluginReleases,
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
    forecast,
    portfolioSummary,
    launchSeries,
    heatmapDays: computeHeatmap(completedSeries, liveIntradayPoint, releasesByDate),
    weekdays: computeWeekdays(completedSeries),
    activeDaysCount: completedSeries.length,
  };
}
