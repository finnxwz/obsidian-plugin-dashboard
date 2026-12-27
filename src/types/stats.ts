export interface PluginMeta {
  id: string;
  name: string;
  author: string;
  description: string;
  repo: string;
  firstSeen: string;
}

export interface DailyPluginEntry {
  downloads: number;
  rank: number | null;
}

export interface DailySnapshot {
  date: string; // YYYY-MM-DD
  totalPlugins: number;
  plugins: Record<string, DailyPluginEntry>;
  isLive?: boolean;
}

export interface EcosystemTierTarget {
  label: string; // e.g. 'Top 50 %'
  targetPercentile: number;
  targetRank: number;
  targetDownloads: number;
  downloadsRemaining: number;
}

export interface EcosystemGap {
  rank: number;
  totalPlugins: number;
  percentile: number;
  nextRank: number | null;
  downloadsToNextRank: number | null;
  nextRankPluginName?: string | null;
  nextTierTarget?: EcosystemTierTarget | null;
}

export interface PluginRelease {
  pluginId: string;
  pluginName: string;
  tag: string;
  name: string;
  publishedDate: string | null; // YYYY-MM-DD (null in Obsidian fallback)
  publishedAt: string | null;
  manifestDownloads: number;
  mainJsDownloads: number | null;
  stylesCssDownloads: number | null;
  isLatest: boolean;
  url: string | null;
  source: 'github' | 'obsidian';
}

export interface HistoryDataset {
  generatedAt: string;
  sourceCommit: string | null;
  githubUsername: string;
  plugins: PluginMeta[];
  ecosystem: Record<string, EcosystemGap>;
  portfolioRankEquivalent: EcosystemGap | null;
  history: DailySnapshot[];
  releases?: Record<string, PluginRelease[]>;
}

export type TimeframeKey = '7d' | '30d' | '90d' | '1y' | 'all';
export type ChartMode = 'cumulative' | 'daily' | 'launch';
export type DailyGranularity = 'day' | 'week' | 'month';
export type SelectedScope = 'all' | string;
export type PortfolioSortKey = 'downloads' | 'delta' | 'rank' | 'share' | 'name';
export type SortDirection = 'asc' | 'desc';

export type LiveSource = 'github-live' | 'obsidian-daily' | 'snapshot';

export interface LiveStatus {
  state: 'loading' | 'syncing' | 'live' | 'snapshot' | 'error';
  source?: LiveSource;
  syncedAt: string | null;
  latestDate: string | null;
  message?: string;
}

export interface DailySeriesPoint {
  date: string;
  downloads: number;
  dailyDelta: number;
  rollingAvg7d: number;
  rank: number | null;
  totalPlugins: number;
  isLive?: boolean;
}

export interface PluginSplitSeries {
  pluginId: string;
  name: string;
  color: string;
  points: Array<{
    date: string;
    downloads: number;
    dailyDelta: number;
    isLive?: boolean;
  }>;
}

export interface AggregatedDeltaBucket {
  key: string;
  label: string;
  fullLabel: string;
  startDate: string;
  endDate: string;
  delta: number;
  cumulativeEnd: number;
  rollingAvg: number;
  isLive?: boolean;
  isPartial?: boolean;
  byPlugin: Array<{
    pluginId: string;
    name: string;
    color: string;
    delta: number;
  }>;
  releases: PluginRelease[];
}

export interface ForecastProjection {
  reachesMilestone: boolean;
  targetDownloads: number;
  milestoneValue: number;
  estimatedDate: string;
  estimatedDaysLeft: number;
  dailyRate: number;
  points: Array<{
    date: string;
    downloads: number;
  }>;
}

export interface LaunchSeries {
  pluginId: string;
  name: string;
  color: string;
  firstSeen: string;
  currentDownloads: number;
  points: Array<{
    dayIndex: number;
    date: string;
    downloads: number;
  }>;
}

export interface PortfolioPluginSummary {
  meta: PluginMeta;
  color: string;
  currentDownloads: number;
  sharePct: number;
  last24hDelta: number;
  last24hGrowthPct: number | null;
  last7dDelta: number;
  periodDelta: number;
  periodGrowthPct: number | null;
  avgPerDay30d: number;
  rank: number | null;
  rankChangeSinceStart: number | null;
  percentile: number | null;
  sparkline: number[];
  latestReleaseTag: string | null;
}

export interface PortfolioHighlights {
  topMover7d: {
    pluginId: string;
    name: string;
    color: string;
    delta7d: number;
    shareOfWeekPct: number;
  } | null;
  fastestPace: {
    pluginId: string;
    name: string;
    color: string;
    avgPerDay30d: number;
    firstSeen: string;
  } | null;
  bestRanked: {
    pluginId: string;
    name: string;
    color: string;
    rank: number;
    percentile: number | null;
  } | null;
  biggestRankClimb: {
    pluginId: string;
    name: string;
    color: string;
    rankGain: number;
    firstSeen: string;
  } | null;
}

export interface MilestoneInfo {
  currentDownloads: number;
  previousMilestone: number;
  nextMilestone: number;
  progressPct: number;
  remaining: number;
  estimatedDate: string | null;
  estimatedDaysLeft: number | null;
  achieved: Array<{
    value: number;
    date: string;
  }>;
}

export interface WeekdayBucket {
  weekdayIndex: number; // 0 = Mo ... 6 = So
  label: string;
  shortLabel: string;
  averageDownloads: number;
  totalDownloads: number;
  sampleDays: number;
  isPeak: boolean;
}

export interface HeatmapDay {
  date: string;
  delta: number;
  liveExtraDelta?: number;
  cumulative: number;
  level: 0 | 1 | 2 | 3 | 4;
  weekdayIndex: number; // 0 = Mo ... 6 = So
  inScope: boolean;
  releases: PluginRelease[];
}

export interface VisitDeltaInfo {
  deltaDownloads: number;
  previousTotal: number;
  previousVisitedAt: string;
}

export interface DashboardAnalytics {
  scope: SelectedScope;
  activePlugin: PluginMeta | null;
  timeframe: TimeframeKey;
  timeframeLabel: string;
  fullSeries: DailySeriesPoint[];
  completedSeries: DailySeriesPoint[];
  filteredSeries: DailySeriesPoint[];
  splitSeries: PluginSplitSeries[];
  releasesInScope: PluginRelease[];
  activePluginReleases: PluginRelease[];
  currentDownloads: number;
  last24hDelta: number;
  last24hGrowthPct: number | null;
  hasLiveIntraday: boolean;
  periodStartDownloads: number;
  periodDelta: number;
  periodGrowthPct: number | null;
  avgPerDayPeriod: number;
  avgPerDay30d: number;
  paceMinutesPerDownload: number | null;
  currentStreakDays: number;
  bestDay: { date: string; delta: number; isLive?: boolean } | null;
  bestWeek: { startDate: string; endDate: string; total: number } | null;
  momentum: {
    last7d: number;
    prev7d: number;
    changePct: number | null;
    available: boolean;
  };
  ecosystem: EcosystemGap | null;
  portfolioHighlights: PortfolioHighlights;
  rankChangeSinceStart: number | null;
  rankHistory: Array<{ date: string; rank: number; totalPlugins: number }>;
  milestones: MilestoneInfo;
  forecast: ForecastProjection | null;
  portfolioSummary: PortfolioPluginSummary[];
  launchSeries: LaunchSeries[];
  heatmapDays: HeatmapDay[];
  weekdays: WeekdayBucket[];
  activeDaysCount: number;
}
