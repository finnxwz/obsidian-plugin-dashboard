import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityPatterns } from './components/ActivityPatterns';
import { DashboardSkeleton, ErrorPanel } from './components/DashboardSkeleton';
import { EcosystemMilestonesPanel } from './components/EcosystemMilestonesPanel';
import { Header } from './components/Header';
import { HeroChart } from './components/HeroChart';
import { MetricStrip } from './components/MetricStrip';
import { PortfolioTable } from './components/PortfolioTable';
import { RankTrendPanel } from './components/RankTrendPanel';
import { VersionsPanel } from './components/VersionsPanel';
import { useTheme } from './hooks/useTheme';
import type {
  ChartMode,
  DailyGranularity,
  HistoryDataset,
  LiveStatus,
  SelectedScope,
  TimeframeKey,
  VisitDeltaInfo,
} from './types/stats';
import { computeDashboardAnalytics } from './utils/analytics';
import { formatDateFull } from './utils/format';
import { loadStaticHistory, mergeLiveObsidianStats } from './utils/liveSync';
import { readInitialUrlState, writeUrlState } from './utils/urlState';
import { computeVisitDelta, readStoredVisit, writeStoredVisit } from './utils/visitTracker';

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const initialUrl = useMemo(() => readInitialUrlState(), []);

  const [dataset, setDataset] = useState<HistoryDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedScope, setSelectedScope] = useState<SelectedScope>(initialUrl.scope);
  const [timeframe, setTimeframe] = useState<TimeframeKey>(initialUrl.timeframe);
  const [chartMode, setChartMode] = useState<ChartMode>(initialUrl.chartMode);
  const [granularity, setGranularity] = useState<DailyGranularity>(initialUrl.granularity);
  const [splitByPlugin, setSplitByPlugin] = useState<boolean>(initialUrl.splitByPlugin);
  const [showForecast, setShowForecast] = useState<boolean>(initialUrl.showForecast);
  const [showVersions, setShowVersions] = useState<boolean>(initialUrl.showVersions);
  const [visitDelta, setVisitDelta] = useState<VisitDeltaInfo | null>(null);

  const [liveStatus, setLiveStatus] = useState<LiveStatus>({
    state: 'loading',
    syncedAt: null,
    latestDate: null,
  });

  const baseDatasetRef = useRef<HistoryDataset | null>(null);
  const syncAbortRef = useRef<AbortController | null>(null);
  const previousVisitRef = useRef(readStoredVisit());
  const visitRecordedRef = useRef(false);

  // Persist active filter state in URL query parameters
  useEffect(() => {
    writeUrlState({
      scope: selectedScope,
      timeframe,
      chartMode,
      granularity,
      splitByPlugin,
      showForecast,
      showVersions,
    });
  }, [selectedScope, timeframe, chartMode, granularity, splitByPlugin, showForecast, showVersions]);

  const recordVisitIfSettled = useCallback((settledDataset: HistoryDataset) => {
    const lastSnap = settledDataset.history[settledDataset.history.length - 1];
    if (!lastSnap) return;
    const total = settledDataset.plugins.reduce(
      (sum, p) => sum + (lastSnap.plugins[p.id]?.downloads ?? 0),
      0
    );
    if (total <= 0) return;

    if (!visitRecordedRef.current) {
      visitRecordedRef.current = true;
      const delta = computeVisitDelta(previousVisitRef.current, total);
      setVisitDelta(delta);
    }
    writeStoredVisit(total);
  }, []);

  const runLiveSync = useCallback(
    async (sourceData: HistoryDataset, forceRefresh = false) => {
      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;

      const latestSnapshotDate =
        sourceData.history[sourceData.history.length - 1]?.date ?? null;

      setLiveStatus({
        state: 'syncing',
        syncedAt: null,
        latestDate: latestSnapshotDate,
        message: 'Prüfe Live-Zähler & Versionen über GitHub …',
      });

      try {
        const { dataset: merged, syncedAt, source, message } = await mergeLiveObsidianStats(
          sourceData,
          { forceRefresh, signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setDataset(merged);
        recordVisitIfSettled(merged);
        setLiveStatus({
          state: 'live',
          source,
          syncedAt,
          latestDate: merged.history[merged.history.length - 1]?.date ?? latestSnapshotDate,
          message,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        recordVisitIfSettled(sourceData);
        setLiveStatus({
          state: 'snapshot',
          source: 'snapshot',
          syncedAt: null,
          latestDate: latestSnapshotDate,
          message:
            err instanceof Error
              ? `Fallback auf letzten täglichen Snapshot (${err.message})`
              : 'Fallback auf letzten täglichen Snapshot',
        });
      }
    },
    [recordVisitIfSettled]
  );

  const loadAllData = useCallback(async () => {
    setLoadError(null);
    setLiveStatus({ state: 'loading', syncedAt: null, latestDate: null });
    try {
      const staticData = await loadStaticHistory();
      baseDatasetRef.current = staticData;
      setDataset(staticData);
      void runLiveSync(staticData);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unbekannter Fehler beim Laden der Plugin-Statistiken.'
      );
      setLiveStatus({ state: 'error', syncedAt: null, latestDate: null });
    }
  }, [runLiveSync]);

  useEffect(() => {
    void loadAllData();
    return () => {
      syncAbortRef.current?.abort();
    };
  }, [loadAllData]);

  // Escape resets individual plugin filter back to portfolio overview
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedScope !== 'all') {
        setSelectedScope('all');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedScope]);

  const analytics = useMemo(() => {
    if (!dataset) return null;
    return computeDashboardAnalytics(dataset, selectedScope, timeframe, isDark);
  }, [dataset, selectedScope, timeframe, isDark]);

  const totalPortfolioDownloads = useMemo(() => {
    if (!analytics) return 0;
    return analytics.portfolioSummary.reduce((sum, p) => sum + p.currentDownloads, 0);
  }, [analytics]);

  const portfolioSparkline = useMemo(() => {
    if (!analytics) return [];
    const base = analytics.completedSeries.slice(-30).map((p) => p.downloads);
    if (analytics.hasLiveIntraday && base.length > 0) {
      base[base.length - 1] = analytics.currentDownloads;
    }
    return base;
  }, [analytics]);

  const handleManualRefresh = () => {
    if (baseDatasetRef.current) {
      void runLiveSync(baseDatasetRef.current, true);
    } else {
      void loadAllData();
    }
  };

  if (loadError && !dataset) {
    return <ErrorPanel message={loadError} onRetry={loadAllData} />;
  }

  if (!dataset || !analytics) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)]">
        <div className="h-[97px] border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
        <DashboardSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Header
        githubUsername={dataset.githubUsername}
        plugins={analytics.portfolioSummary}
        totalDownloads={totalPortfolioDownloads}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        liveStatus={liveStatus}
        onRefreshLive={handleManualRefresh}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />

      <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        {/* TIER 1: Trade Republic Interactive Hero Stage */}
        <HeroChart
          analytics={analytics}
          timeframe={timeframe}
          onChangeTimeframe={setTimeframe}
          chartMode={chartMode}
          onChangeChartMode={setChartMode}
          granularity={granularity}
          onChangeGranularity={setGranularity}
          splitByPlugin={splitByPlugin}
          onToggleSplitByPlugin={() => setSplitByPlugin((prev) => !prev)}
          showForecast={showForecast}
          onToggleForecast={() => setShowForecast((prev) => !prev)}
          showVersions={showVersions}
          onToggleVersions={() => setShowVersions((prev) => !prev)}
          visitDelta={visitDelta}
          onDismissVisitDelta={() => setVisitDelta(null)}
        />

        {/* TIER 2: Clean Hairline Supporting Metrics Strip */}
        <MetricStrip analytics={analytics} />

        {/* TIER 3: Full-width Portfolio + Highlights/Milestones row on homepage, or 7/5 split on single plugin */}
        {analytics.activePlugin ? (
          <section
            aria-label="Rang und Ökosystem"
            className="grid grid-cols-1 gap-6 py-8 lg:grid-cols-12 lg:items-stretch"
          >
            <div className="flex flex-col lg:col-span-7">
              <RankTrendPanel analytics={analytics} />
            </div>

            <div className="flex flex-col lg:col-span-5">
              <EcosystemMilestonesPanel
                analytics={analytics}
                layout="stacked"
                onSelectPlugin={(id) => setSelectedScope(id)}
              />
            </div>
          </section>
        ) : (
          <>
            <section aria-label="Portfolio-Vergleich" className="py-8">
              <PortfolioTable
                plugins={analytics.portfolioSummary}
                totalDownloads={analytics.currentDownloads}
                totalPeriodDelta={analytics.periodDelta}
                totalPeriodGrowthPct={analytics.periodGrowthPct}
                totalLast24hDelta={analytics.last24hDelta}
                totalLast24hGrowthPct={analytics.last24hGrowthPct}
                portfolioSparkline={portfolioSparkline}
                hasLiveIntraday={analytics.hasLiveIntraday}
                timeframe={timeframe}
                timeframeLabel={analytics.timeframeLabel}
                onSelectPlugin={(id) => setSelectedScope(id)}
              />
            </section>

            <EcosystemMilestonesPanel
              analytics={analytics}
              layout="horizontal"
              onSelectPlugin={(id) => setSelectedScope(id)}
            />
          </>
        )}

        {/* TIER 3B (Single plugin only): Versions & manifest.json vs main.js breakdown */}
        {analytics.activePlugin && (
          <VersionsPanel
            pluginName={analytics.activePlugin.name}
            versions={analytics.activePluginReleases}
            isLoading={liveStatus.state === 'syncing' || liveStatus.state === 'loading'}
          />
        )}

        {/* TIER 4: Activity Heatmap & Weekday Pattern */}
        <ActivityPatterns analytics={analytics} />

        {/* Quiet minimal footer */}
        <footer className="mt-12 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-tertiary)] sm:flex-row sm:items-center sm:justify-between">
          <div>
            Datenquelle:{' '}
            <a
              href="https://github.com/obsidianmd/obsidian-releases"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[var(--border-default)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
            >
              obsidianmd/obsidian-releases
            </a>{' '}
            &amp; GitHub · Automatischer täglicher Snapshot via GitHub Actions
          </div>
          <div className="tabular-nums">
            v{__APP_VERSION__} · {formatDateFull(__APP_VERSION_DATE__)}
            {dataset.plugins.length > 0 ? ` · ${dataset.plugins.length} Plugins erkannt` : ''}
          </div>
        </footer>
      </main>
    </div>
  );
}

export default App;
