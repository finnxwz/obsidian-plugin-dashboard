import { Download, Tag, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  ChartMode,
  DailyGranularity,
  DashboardAnalytics,
  PluginRelease,
  TimeframeKey,
  VisitDeltaInfo,
} from '../types/stats';
import { buildAggregatedDeltaBuckets, TIMEFRAME_OPTIONS } from '../utils/analytics';
import {
  formatDateFull,
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatSignedNumber,
  formatSignedPercent,
  formatVisitTimestamp,
  formatWeekdayDate,
} from '../utils/format';

interface HeroChartProps {
  analytics: DashboardAnalytics;
  timeframe: TimeframeKey;
  onChangeTimeframe: (tf: TimeframeKey) => void;
  chartMode: ChartMode;
  onChangeChartMode: (mode: ChartMode) => void;
  granularity: DailyGranularity;
  onChangeGranularity: (g: DailyGranularity) => void;
  splitByPlugin: boolean;
  onToggleSplitByPlugin: () => void;
  showForecast: boolean;
  onToggleForecast: () => void;
  showVersions: boolean;
  onToggleVersions: () => void;
  visitDelta: VisitDeltaInfo | null;
  onDismissVisitDelta: () => void;
}

const CHART_MODES: Array<{ key: ChartMode; label: string }> = [
  { key: 'cumulative', label: 'Gesamt' },
  { key: 'daily', label: 'Zuwachs' },
  { key: 'launch', label: 'Seit Launch' },
];

const GRANULARITY_OPTIONS: Array<{ key: DailyGranularity; label: string }> = [
  { key: 'day', label: 'Tag' },
  { key: 'week', label: 'Woche' },
  { key: 'month', label: 'Monat' },
];

function computeNiceTicks(minVal: number, maxVal: number, count = 4): number[] {
  if (maxVal <= minVal) {
    return [0, Math.max(1, Math.ceil(maxVal))];
  }
  const range = maxVal - minVal;
  const roughStep = range / (count - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;

  let niceStep = magnitude;
  if (residual > 5) niceStep = 10 * magnitude;
  else if (residual > 2.5) niceStep = 5 * magnitude;
  else if (residual > 2) niceStep = 2.5 * magnitude;
  else if (residual > 1) niceStep = 2 * magnitude;

  const start = Math.floor(minVal / niceStep) * niceStep;
  const end = Math.ceil(maxVal / niceStep) * niceStep;
  const ticks: number[] = [];
  for (let v = start; v <= end + niceStep * 0.001; v += niceStep) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return ticks.length >= 2 ? ticks : [start, end];
}

export function HeroChart({
  analytics,
  timeframe,
  onChangeTimeframe,
  chartMode,
  onChangeChartMode,
  granularity,
  onChangeGranularity,
  splitByPlugin,
  onToggleSplitByPlugin,
  showForecast,
  onToggleForecast,
  showVersions,
  onToggleVersions,
  visitDelta,
  onDismissVisitDelta,
}: HeroChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverForecast, setHoverForecast] = useState(false);
  const gradientId = useId().replace(/:/g, '');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const nextWidth = Math.round(el.getBoundingClientRect().width);
      if (nextWidth > 0) setWidth(nextWidth);
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setHoverIdx(null);
    setHoverForecast(false);
  }, [analytics.scope, timeframe, chartMode, granularity, splitByPlugin, showForecast]);

  const series = analytics.filteredSeries;
  const splitSeries = analytics.splitSeries;
  const launchSeries = analytics.launchSeries;
  const isPortfolio = analytics.scope === 'all';
  const isSplitCumulative = chartMode === 'cumulative' && isPortfolio && splitByPlugin;
  const isStackedDaily = chartMode === 'daily' && isPortfolio && splitByPlugin;
  const isForecastVisible =
    chartMode === 'cumulative' && !isSplitCumulative && showForecast && Boolean(analytics.forecast);

  const deltaBuckets = useMemo(
    () => (chartMode === 'daily' ? buildAggregatedDeltaBuckets(analytics, granularity) : []),
    [analytics, chartMode, granularity]
  );

  // Version markers mapped onto filteredSeries indices for cumulative chart
  const cumulativeVersionMarkers = useMemo(() => {
    if (chartMode !== 'cumulative' || series.length === 0) return [];
    const dateToIdx = new Map<string, number>();
    series.forEach((pt, idx) => {
      if (!pt.isLive) dateToIdx.set(pt.date, idx);
    });

    const firstDate = series[0].date;
    const lastDate = series[series.length - 1].date;
    const grouped = new Map<number, PluginRelease[]>();

    for (const rel of analytics.releasesInScope) {
      if (!rel.publishedDate) continue;
      if (rel.publishedDate < firstDate || rel.publishedDate > lastDate) continue;
      let idx = dateToIdx.get(rel.publishedDate);
      if (idx === undefined) {
        idx = series.findIndex((pt) => !pt.isLive && pt.date >= rel.publishedDate!);
        if (idx < 0) continue;
      }
      const list = grouped.get(idx);
      if (list) list.push(rel);
      else grouped.set(idx, [rel]);
    }

    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([seriesIdx, releases]) => ({
        seriesIdx,
        date: series[seriesIdx].date,
        downloads: series[seriesIdx].downloads,
        releases,
      }));
  }, [chartMode, series, analytics.releasesInScope]);

  const hasVisibleVersions = useMemo(() => {
    if (chartMode === 'cumulative') return cumulativeVersionMarkers.length > 0;
    if (chartMode === 'daily') return deltaBuckets.some((b) => b.releases.length > 0);
    return false;
  }, [chartMode, cumulativeVersionMarkers, deltaBuckets]);

  const versionLookupBySeriesIdx = useMemo(() => {
    const map = new Map<number, PluginRelease[]>();
    for (const m of cumulativeVersionMarkers) {
      map.set(m.seriesIdx, m.releases);
    }
    return map;
  }, [cumulativeVersionMarkers]);

  const isCompact = width < 540;
  const height = isCompact ? 248 : 304;
  const showTopVersionRail =
    showVersions &&
    hasVisibleVersions &&
    (chartMode === 'daily' || (chartMode === 'cumulative' && !isSplitCumulative));
  const padTop = showTopVersionRail ? 36 : 22;
  const padBottom = 30;
  const padLeft = isCompact ? 38 : 48;
  const padRight =
    chartMode === 'launch' || isSplitCumulative
      ? isCompact
        ? 80
        : 112
      : isForecastVisible
      ? isCompact
        ? 44
        : 56
      : 14;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(100, height - padTop - padBottom);

  const forecastFraction = useMemo(() => {
    if (!isForecastVisible || !analytics.forecast) return 0;
    const histDays = Math.max(7, analytics.filteredSeries.length);
    const ratio = analytics.forecast.estimatedDaysLeft / (histDays + analytics.forecast.estimatedDaysLeft);
    return Math.min(0.26, Math.max(0.15, ratio));
  }, [isForecastVisible, analytics.forecast, analytics.filteredSeries.length]);

  const histPlotW = plotW * (1 - forecastFraction);

  const maxLaunchDay = useMemo(() => {
    return launchSeries.reduce((max, s) => Math.max(max, s.points.length - 1), 1);
  }, [launchSeries]);

  const yMetrics = useMemo(() => {
    if (chartMode === 'cumulative') {
      if (isSplitCumulative) {
        const vals = splitSeries.flatMap((s) => s.points.map((p) => p.downloads));
        const rawMax = vals.length ? Math.max(...vals, 10) : 10;
        const ticks = computeNiceTicks(0, rawMax * 1.08, 4);
        return { min: 0, max: ticks[ticks.length - 1], ticks };
      }

      const values = series.map((p) => p.downloads);
      if (isForecastVisible && analytics.forecast) {
        values.push(analytics.forecast.targetDownloads);
      }
      const rawMin = values.length ? Math.min(...values) : 0;
      const rawMax = values.length ? Math.max(...values) : 10;
      const padding = Math.max(2, (rawMax - rawMin) * 0.08);
      const minBound = timeframe === 'all' ? 0 : Math.max(0, rawMin - padding);
      const maxBound = rawMax + padding;
      const ticks = computeNiceTicks(minBound, maxBound, 4);
      return {
        min: ticks[0],
        max: ticks[ticks.length - 1],
        ticks,
      };
    }

    if (chartMode === 'daily') {
      const values = deltaBuckets.map((b) =>
        granularity === 'day' ? Math.max(b.delta, b.rollingAvg) : b.delta
      );
      const rawMax = values.length ? Math.max(...values, 4) : 4;
      const ticks = computeNiceTicks(0, rawMax * 1.1, 4);
      return {
        min: 0,
        max: ticks[ticks.length - 1],
        ticks,
      };
    }

    const allVals = launchSeries.flatMap((s) => s.points.map((p) => p.downloads));
    const rawMax = allVals.length ? Math.max(...allVals, 10) : 10;
    const ticks = computeNiceTicks(0, rawMax * 1.06, 4);
    return {
      min: 0,
      max: ticks[ticks.length - 1],
      ticks,
    };
  }, [
    chartMode,
    isSplitCumulative,
    splitSeries,
    series,
    isForecastVisible,
    analytics.forecast,
    timeframe,
    deltaBuckets,
    granularity,
    launchSeries,
  ]);

  const toY = (val: number) => {
    const span = Math.max(1, yMetrics.max - yMetrics.min);
    const ratio = (val - yMetrics.min) / span;
    return padTop + plotH - ratio * plotH;
  };

  const toSeriesX = (idx: number) => {
    if (series.length <= 1) return padLeft + histPlotW / 2;
    return padLeft + (idx / (series.length - 1)) * histPlotW;
  };

  const toBucketX = (idx: number) => {
    const count = deltaBuckets.length;
    if (count <= 1) return padLeft + plotW / 2;
    const inset = Math.min(28, plotW / (count * 2));
    return padLeft + inset + (idx / (count - 1)) * (plotW - inset * 2);
  };

  const toLaunchX = (dayIndex: number) => {
    if (maxLaunchDay <= 0) return padLeft;
    return padLeft + (dayIndex / maxLaunchDay) * plotW;
  };

  const forecastEndX = padLeft + plotW;

  const cumulativePaths = useMemo(() => {
    if (chartMode !== 'cumulative' || isSplitCumulative || series.length === 0) {
      return { line: '', area: '' };
    }
    const coords = series.map((pt, idx) => ({
      x: toSeriesX(idx),
      y: toY(pt.downloads),
    }));
    const line = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');
    const baseY = (padTop + plotH).toFixed(1);
    const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${baseY} L${coords[0].x.toFixed(1)},${baseY} Z`;
    return { line, area };
  }, [chartMode, isSplitCumulative, series, width, height, yMetrics, histPlotW]);

  const splitEndLabels = useMemo(() => {
    if (!isSplitCumulative) return [];
    const items = splitSeries
      .map((s) => {
        const last = s.points[s.points.length - 1];
        if (!last) return null;
        return {
          pluginId: s.pluginId,
          name: s.name,
          color: s.color,
          x: toSeriesX(s.points.length - 1) + 8,
          y: toY(last.downloads) + 4,
          downloads: last.downloads,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    items.sort((a, b) => a.y - b.y);
    const minGap = 16;
    for (let i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < minGap) {
        items[i].y = items[i - 1].y + minGap;
      }
    }
    const maxY = padTop + plotH - 4;
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].y > maxY) items[i].y = maxY;
      if (i > 0 && items[i].y - items[i - 1].y < minGap) {
        items[i - 1].y = items[i].y - minGap;
      }
    }
    return items;
  }, [isSplitCumulative, splitSeries, width, height, yMetrics, histPlotW]);

  const dailyAvgPath = useMemo(() => {
    if (chartMode !== 'daily' || granularity !== 'day' || deltaBuckets.length === 0) return '';
    return deltaBuckets
      .map((b, idx) => {
        const x = toBucketX(idx);
        const y = toY(b.rollingAvg);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartMode, granularity, deltaBuckets, width, height, yMetrics]);

  const launchLabels = useMemo(() => {
    if (chartMode !== 'launch') return [];
    const rightEdgeItems: Array<{
      pluginId: string;
      name: string;
      color: string;
      x: number;
      y: number;
      anchor: 'start' | 'middle';
      downloads: number;
    }> = [];
    const midChartItems: typeof rightEdgeItems = [];

    for (const s of launchSeries) {
      if (s.points.length === 0) continue;
      const last = s.points[s.points.length - 1];
      const endRatio = maxLaunchDay > 0 ? last.dayIndex / maxLaunchDay : 1;
      const dotX = toLaunchX(last.dayIndex);
      const dotY = toY(last.downloads);

      if (endRatio >= 0.8) {
        rightEdgeItems.push({
          pluginId: s.pluginId,
          name: s.name,
          color: s.color,
          x: dotX + 8,
          y: dotY + 4,
          anchor: 'start',
          downloads: last.downloads,
        });
      } else {
        const lookaheadStart = last.dayIndex + 1;
        const lookaheadEnd = Math.min(
          maxLaunchDay,
          last.dayIndex + Math.max(4, Math.round(maxLaunchDay * 0.14))
        );
        const hasRightCrossing = launchSeries.some((other) => {
          if (other.pluginId === s.pluginId) return false;
          for (let d = lookaheadStart; d <= lookaheadEnd; d++) {
            const pt = other.points[d];
            if (pt && Math.abs(toY(pt.downloads) - dotY) < 16) {
              return true;
            }
          }
          return false;
        });

        midChartItems.push({
          pluginId: s.pluginId,
          name: s.name,
          color: s.color,
          x: hasRightCrossing ? dotX : dotX + 8,
          y: hasRightCrossing ? Math.max(padTop + 12, dotY - 11) : dotY + 4,
          anchor: hasRightCrossing ? 'middle' : 'start',
          downloads: last.downloads,
        });
      }
    }

    rightEdgeItems.sort((a, b) => a.y - b.y);
    const minGap = 16;
    for (let i = 1; i < rightEdgeItems.length; i++) {
      if (rightEdgeItems[i].y - rightEdgeItems[i - 1].y < minGap) {
        rightEdgeItems[i].y = rightEdgeItems[i - 1].y + minGap;
      }
    }
    const maxY = padTop + plotH - 4;
    for (let i = rightEdgeItems.length - 1; i >= 0; i--) {
      if (rightEdgeItems[i].y > maxY) rightEdgeItems[i].y = maxY;
      if (i > 0 && rightEdgeItems[i].y - rightEdgeItems[i - 1].y < minGap) {
        rightEdgeItems[i - 1].y = rightEdgeItems[i].y - minGap;
      }
    }

    return [...rightEdgeItems, ...midChartItems];
  }, [chartMode, launchSeries, width, height, yMetrics, maxLaunchDay]);

  const xTickIndices = useMemo(() => {
    if (chartMode === 'launch') {
      const steps = isCompact ? 3 : 5;
      const indices: number[] = [];
      for (let i = 0; i <= steps; i++) {
        indices.push(Math.round((i / steps) * maxLaunchDay));
      }
      return Array.from(new Set(indices));
    }
    if (chartMode === 'daily') {
      const count = deltaBuckets.length;
      if (count <= 1) return [0];
      if (granularity === 'month' || count <= 7) {
        return deltaBuckets.map((_, i) => i);
      }
      const desired = isCompact ? 3 : 5;
      const out: number[] = [];
      for (let i = 0; i < desired; i++) {
        out.push(Math.round((i / (desired - 1)) * (count - 1)));
      }
      return Array.from(new Set(out));
    }
    if (series.length <= 1) return [0];
    const desired = isCompact ? 3 : 5;
    const count = Math.min(desired, series.length);
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      out.push(Math.round((i / (count - 1)) * (series.length - 1)));
    }
    return Array.from(new Set(out));
  }, [chartMode, series.length, deltaBuckets, granularity, maxLaunchDay, isCompact]);

  const handlePointer = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left - padLeft;

    if (chartMode === 'launch') {
      const ratio = Math.min(1, Math.max(0, relX / plotW));
      setHoverForecast(false);
      setHoverIdx(Math.round(ratio * maxLaunchDay));
      return;
    }

    if (chartMode === 'daily') {
      if (deltaBuckets.length === 0) return;
      const inset = Math.min(28, plotW / (deltaBuckets.length * 2));
      const usableW = Math.max(1, plotW - inset * 2);
      const ratio = Math.min(1, Math.max(0, (relX - inset) / usableW));
      setHoverForecast(false);
      setHoverIdx(Math.round(ratio * (deltaBuckets.length - 1)));
      return;
    }

    if (series.length === 0) return;

    if (isForecastVisible && relX > histPlotW + 8) {
      setHoverIdx(null);
      setHoverForecast(true);
      return;
    }

    setHoverForecast(false);
    const ratio = Math.min(1, Math.max(0, relX / Math.max(1, histPlotW)));
    setHoverIdx(Math.round(ratio * (series.length - 1)));
  };

  const scrubbedPoint =
    chartMode === 'cumulative' && hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;
  const scrubbedBucket =
    chartMode === 'daily' && hoverIdx !== null && deltaBuckets[hoverIdx]
      ? deltaBuckets[hoverIdx]
      : null;

  const scrubbedVersions =
    chartMode === 'cumulative' && hoverIdx !== null
      ? versionLookupBySeriesIdx.get(hoverIdx) ?? []
      : chartMode === 'daily' && scrubbedBucket
      ? scrubbedBucket.releases
      : [];

  let heroPrimaryValue = formatNumber(analytics.currentDownloads);
  let heroDeltaValue: string | null = null;
  let heroDeltaPositive = true;
  let heroContextLabel = analytics.timeframeLabel;

  if (chartMode === 'cumulative') {
    if (hoverForecast && analytics.forecast) {
      heroPrimaryValue = `~${formatNumber(analytics.forecast.targetDownloads)}`;
      heroDeltaPositive = true;
      heroDeltaValue = analytics.forecast.reachesMilestone
        ? `Meilenstein-Prognose (in ~${formatNumber(analytics.forecast.estimatedDaysLeft)} Tagen)`
        : `+${formatNumber(
            analytics.forecast.targetDownloads - analytics.currentDownloads
          )} projiziert`;
      heroContextLabel = `ca. ${formatDateFull(analytics.forecast.estimatedDate)} · bei Ø ${formatDecimal(
        analytics.forecast.dailyRate
      )} / Tag`;
    } else if (scrubbedPoint) {
      heroPrimaryValue = formatNumber(scrubbedPoint.downloads);
      if (timeframe === 'all') {
        heroDeltaPositive = scrubbedPoint.dailyDelta > 0;
        heroDeltaValue = scrubbedPoint.isLive
          ? `${formatSignedNumber(scrubbedPoint.dailyDelta)} seit 01:15 Uhr`
          : `${formatSignedNumber(scrubbedPoint.dailyDelta)} an diesem Tag`;
        heroContextLabel = scrubbedPoint.isLive
          ? 'Heute (live)'
          : formatWeekdayDate(scrubbedPoint.date);
      } else {
        const deltaFromStart = scrubbedPoint.downloads - analytics.periodStartDownloads;
        const pctFromStart =
          analytics.periodStartDownloads > 0
            ? (deltaFromStart / analytics.periodStartDownloads) * 100
            : null;
        heroDeltaPositive = deltaFromStart >= 0;
        heroDeltaValue =
          pctFromStart !== null
            ? `${formatSignedNumber(deltaFromStart)} (${formatSignedPercent(pctFromStart)})`
            : `${formatSignedNumber(deltaFromStart)} im Zeitraum`;
        heroContextLabel = scrubbedPoint.isLive
          ? `Heute (live) · ${formatSignedNumber(scrubbedPoint.dailyDelta)} seit 01:15 Uhr`
          : `${formatWeekdayDate(scrubbedPoint.date)} · ${formatSignedNumber(
              scrubbedPoint.dailyDelta
            )} an diesem Tag`;
      }
    } else if (timeframe === 'all') {
      heroPrimaryValue = formatNumber(analytics.currentDownloads);
      heroDeltaPositive = analytics.last24hDelta > 0;
      heroDeltaValue =
        analytics.last24hGrowthPct !== null
          ? `${formatSignedNumber(analytics.last24hDelta)} (${formatSignedPercent(
              analytics.last24hGrowthPct
            )})`
          : formatSignedNumber(analytics.last24hDelta);
      heroContextLabel = analytics.hasLiveIntraday
        ? 'Heute (seit ca. 01:15 Uhr)'
        : 'Letzte 24 Stunden';
    } else {
      heroPrimaryValue = formatNumber(analytics.currentDownloads);
      heroDeltaPositive = analytics.periodDelta >= 0;
      heroDeltaValue =
        analytics.periodGrowthPct !== null
          ? `${formatSignedNumber(analytics.periodDelta)} (${formatSignedPercent(
              analytics.periodGrowthPct
            )})`
          : formatSignedNumber(analytics.periodDelta);
      heroContextLabel = analytics.timeframeLabel;
    }
  } else if (chartMode === 'daily') {
    if (scrubbedBucket) {
      heroPrimaryValue = formatSignedNumber(scrubbedBucket.delta);
      heroDeltaPositive = scrubbedBucket.delta > 0;
      if (granularity === 'day') {
        heroDeltaValue = `7-Tage-Ø ${formatDecimal(scrubbedBucket.rollingAvg)} / Tag`;
        heroContextLabel = `${scrubbedBucket.fullLabel} · Gesamt ${formatNumber(
          scrubbedBucket.cumulativeEnd
        )}`;
      } else {
        const prevBucket =
          hoverIdx !== null && hoverIdx > 0 ? deltaBuckets[hoverIdx - 1] : null;
        const pctVsPrev =
          prevBucket && prevBucket.delta > 0 && !scrubbedBucket.isPartial
            ? ((scrubbedBucket.delta - prevBucket.delta) / prevBucket.delta) * 100
            : null;
        heroDeltaValue =
          pctVsPrev !== null
            ? `${formatSignedPercent(pctVsPrev)} ggü. ${
                granularity === 'week' ? 'Vorwoche' : 'Vormonat'
              }`
            : `Gesamtstand ${formatNumber(scrubbedBucket.cumulativeEnd)}`;
        heroContextLabel = scrubbedBucket.fullLabel;
      }
    } else {
      const totalPeriodGain = deltaBuckets.reduce((acc, b) => acc + b.delta, 0);
      heroPrimaryValue = formatSignedNumber(totalPeriodGain);
      heroDeltaPositive = totalPeriodGain > 0;
      if (granularity === 'day') {
        heroDeltaValue = `Ø ${formatDecimal(analytics.avgPerDayPeriod)} / Tag`;
      } else if (granularity === 'week') {
        const completedBuckets = deltaBuckets.filter((b) => !b.isPartial);
        const avgBase = completedBuckets.length > 0 ? completedBuckets : deltaBuckets;
        const avgWeek =
          avgBase.length > 0
            ? avgBase.reduce((s, b) => s + b.delta, 0) / avgBase.length
            : 0;
        heroDeltaValue = `Ø ${formatDecimal(avgWeek)} / Woche`;
      } else {
        const completedBuckets = deltaBuckets.filter((b) => !b.isPartial);
        const avgBase = completedBuckets.length > 0 ? completedBuckets : deltaBuckets;
        const avgMonth =
          avgBase.length > 0
            ? avgBase.reduce((s, b) => s + b.delta, 0) / avgBase.length
            : 0;
        heroDeltaValue = `Ø ${formatDecimal(avgMonth)} / Monat`;
      }
      heroContextLabel = `Neue Downloads · ${analytics.timeframeLabel}`;
    }
  } else {
    if (hoverIdx !== null) {
      heroPrimaryValue = `Tag ${hoverIdx}`;
      heroDeltaValue = null;
      heroContextLabel = 'Vergleich der kumulierten Downloads ab Veröffentlichung';
    } else {
      heroPrimaryValue = formatNumber(analytics.currentDownloads);
      heroDeltaValue = `${launchSeries.length} Plugins ab Tag 0 verglichen`;
      heroDeltaPositive = true;
      heroContextLabel = 'Normalisierte Wachstumskurven seit Launch';
    }
  }

  const multiPluginHoverBreakdown = useMemo(() => {
    if (chartMode === 'launch' && hoverIdx !== null) {
      return launchSeries
        .map((s) => {
          const pt = s.points[hoverIdx];
          return {
            pluginId: s.pluginId,
            name: s.name,
            color: s.color,
            value: pt ? pt.downloads : null,
            signed: false,
          };
        })
        .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
    }

    if (isSplitCumulative && hoverIdx !== null) {
      return splitSeries
        .map((s) => {
          const pt = s.points[hoverIdx];
          return {
            pluginId: s.pluginId,
            name: s.name,
            color: s.color,
            value: pt ? pt.downloads : null,
            signed: false,
          };
        })
        .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
    }

    if (isStackedDaily && scrubbedBucket) {
      return scrubbedBucket.byPlugin
        .filter((p) => p.delta > 0)
        .map((p) => ({
          pluginId: p.pluginId,
          name: p.name,
          color: p.color,
          value: p.delta,
          signed: true,
        }))
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    }

    return [];
  }, [chartMode, hoverIdx, launchSeries, isSplitCumulative, splitSeries, isStackedDaily, scrubbedBucket]);

  const activeBarWidth =
    deltaBuckets.length > 0
      ? granularity === 'month'
        ? Math.max(18, Math.min(54, (plotW / Math.max(1, deltaBuckets.length)) * 0.48))
        : granularity === 'week'
        ? Math.max(8, Math.min(34, (plotW / Math.max(1, deltaBuckets.length)) * 0.56))
        : Math.max(2, Math.min(18, (plotW / Math.max(1, deltaBuckets.length)) * 0.62))
      : 8;

  const spanText =
    series.length >= 2
      ? `${formatDateShort(series[0].date)} – ${formatDateFull(series[series.length - 1].date)}`
      : series.length === 1
      ? formatDateFull(series[0].date)
      : '';

  const pluginColorById = useMemo(
    () => new Map(analytics.portfolioSummary.map((p) => [p.meta.id, p.color])),
    [analytics.portfolioSummary]
  );

  const versionFlags = useMemo(() => {
    if (!showTopVersionRail) return [];

    type RawMarker = {
      key: string;
      idx: number;
      x: number;
      targetY: number;
      releases: PluginRelease[];
    };

    const raw: RawMarker[] = [];

    if (chartMode === 'cumulative' && !isSplitCumulative) {
      for (const marker of cumulativeVersionMarkers) {
        raw.push({
          key: `cum-${marker.seriesIdx}`,
          idx: marker.seriesIdx,
          x: toSeriesX(marker.seriesIdx),
          targetY: toY(marker.downloads),
          releases: marker.releases,
        });
      }
    } else if (chartMode === 'daily') {
      deltaBuckets.forEach((bucket, idx) => {
        if (bucket.releases.length === 0) return;
        raw.push({
          key: `day-${bucket.key}`,
          idx,
          x: toBucketX(idx),
          targetY: toY(bucket.delta),
          releases: bucket.releases,
        });
      });
    }

    let lastRightEdge = -Infinity;
    const minLeft = padLeft;
    const maxRight = width - padRight;

    return raw.map((item) => {
      const isFocused = hoverIdx === item.idx;
      const primary = item.releases[0];
      const baseTag = primary.tag.startsWith('v') ? primary.tag : `v${primary.tag}`;
      const label =
        item.releases.length > 1 ? `${baseTag} +${item.releases.length - 1}` : baseTag;

      const uniqueColors = Array.from(
        new Set(
          item.releases.map(
            (r) => pluginColorById.get(r.pluginId) ?? 'var(--text-secondary)'
          )
        )
      ).slice(0, 3);

      const dotsWidth = uniqueColors.length > 0 ? uniqueColors.length * 6 + 4 : 0;
      const fullWidth = Math.round(label.length * 5.6 + dotsWidth + 12);
      const compactWidth = Math.max(16, dotsWidth + 8);

      const idealLeft = item.x - fullWidth / 2;
      const idealRight = item.x + fullWidth / 2;
      const canShowLabel =
        idealLeft >= lastRightEdge + 6 &&
        idealLeft >= minLeft - 4 &&
        idealRight <= maxRight + 4;

      const pillWidth = canShowLabel ? fullWidth : compactWidth;
      const pillX = Math.max(
        minLeft - 4,
        Math.min(maxRight - pillWidth + 4, item.x - pillWidth / 2)
      );

      if (canShowLabel) {
        lastRightEdge = pillX + pillWidth;
      } else {
        lastRightEdge = Math.max(lastRightEdge, pillX + pillWidth);
      }

      return {
        ...item,
        isFocused,
        label,
        showLabel: canShowLabel,
        colors: uniqueColors,
        pillX,
        pillWidth,
      };
    });
  }, [
    showTopVersionRail,
    chartMode,
    isSplitCumulative,
    cumulativeVersionMarkers,
    deltaBuckets,
    hoverIdx,
    pluginColorById,
    width,
    height,
    yMetrics,
    histPlotW,
    padLeft,
    padRight,
  ]);

  return (
    <section aria-label="Download-Verlauf" className="pt-6 pb-2 sm:pt-8">
      {/* Top scope header + mode selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-medium text-[var(--text-secondary)]">
              {analytics.activePlugin
                ? `${analytics.activePlugin.name} · Downloads`
                : 'Alle Plugins · Gesamt-Downloads'}
            </h1>
          </div>

          {/* Giant Trade Republic Hero Figure */}
          <div className="mt-1 flex items-center gap-2.5">
            {(chartMode !== 'launch' || hoverIdx === null) && (
              <Download
                className="h-6 w-6 shrink-0 text-[var(--text-tertiary)] sm:h-7 sm:w-7"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            )}
            <div className="flex items-baseline gap-2.5">
              <span className="tabular-nums text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[48px]">
                {heroPrimaryValue}
              </span>
              {chartMode === 'daily' && !scrubbedBucket && (
                <span className="text-sm font-medium text-[var(--text-tertiary)]">
                  Downloads
                </span>
              )}
            </div>
          </div>

          {/* Live delta, scrubbing breakdown & context line */}
          <div className="mt-1.5 flex min-h-[22px] flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
            {multiPluginHoverBreakdown.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                {chartMode !== 'launch' && (
                  <span className="text-[var(--text-tertiary)]">
                    {scrubbedPoint
                      ? scrubbedPoint.isLive
                        ? 'Heute (live):'
                        : `${formatDateShort(scrubbedPoint.date)}:`
                      : scrubbedBucket
                      ? `${scrubbedBucket.label}:`
                      : ''}
                  </span>
                )}
                {multiPluginHoverBreakdown.map((item) => (
                  <span key={item.pluginId} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      {item.value !== null
                        ? item.signed
                          ? formatSignedNumber(item.value)
                          : formatNumber(item.value)
                        : '–'}
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <>
                {heroDeltaValue && (
                  <span
                    className={`tabular-nums font-semibold ${
                      chartMode === 'launch'
                        ? 'text-[var(--text-secondary)]'
                        : heroDeltaPositive
                        ? 'text-[var(--accent-gain)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {heroDeltaValue}
                  </span>
                )}
                <span className="text-[var(--text-secondary)]">{heroContextLabel}</span>

                {scrubbedVersions.length > 0 && showVersions && (
                  <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[var(--text-primary)]">
                    <span className="text-[var(--text-tertiary)]">·</span>
                    <Tag className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
                    {scrubbedVersions.map((r, i) => (
                      <span
                        key={`${r.pluginId}-${r.tag}`}
                        className="inline-flex items-center gap-1"
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              pluginColorById.get(r.pluginId) ?? 'var(--text-secondary)',
                          }}
                          aria-hidden="true"
                        />
                        <span className="tabular-nums">
                          {isPortfolio ? `${r.pluginName} ${r.tag}` : r.tag}
                        </span>
                        {i < scrubbedVersions.length - 1 && (
                          <span className="text-[var(--text-tertiary)]">,</span>
                        )}
                      </span>
                    ))}
                  </span>
                )}

                {visitDelta && isPortfolio && hoverIdx === null && !hoverForecast && chartMode === 'cumulative' && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-tertiary)]">
                    <span>·</span>
                    <span className="tabular-nums font-medium text-[var(--accent-gain)]">
                      +{formatNumber(visitDelta.deltaDownloads)}
                    </span>
                    <span>seit {formatVisitTimestamp(visitDelta.previousVisitedAt)}</span>
                    <button
                      type="button"
                      onClick={onDismissVisitDelta}
                      aria-label="Hinweis seit letztem Besuch ausblenden"
                      title="Ausblenden"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </>
            )}
          </div>

          {analytics.activePlugin?.description && (
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--text-tertiary)]">
              {analytics.activePlugin.description}
            </p>
          )}
        </div>

        {/* Right controls: primary mode tabs + contextual sub-options */}
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div
            role="tablist"
            aria-label="Diagramm-Ansicht"
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          >
            {CHART_MODES.map((m) => {
              const active = chartMode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeChartMode(m.key)}
                  className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {chartMode !== 'launch' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {chartMode === 'daily' && (
                <div
                  role="group"
                  aria-label="Zeitintervall für Zuwachs"
                  className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
                >
                  {GRANULARITY_OPTIONS.map((g) => {
                    const active = granularity === g.key;
                    return (
                      <button
                        key={g.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeGranularity(g.key)}
                        className={`rounded-[4px] px-2 py-0.5 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                          active
                            ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                            : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {isPortfolio && (
                <button
                  type="button"
                  aria-pressed={splitByPlugin}
                  onClick={onToggleSplitByPlugin}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    splitByPlugin
                      ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>Nach Plugin</span>
                </button>
              )}

              {chartMode === 'cumulative' && !isSplitCumulative && analytics.forecast && (
                <button
                  type="button"
                  aria-pressed={showForecast}
                  onClick={onToggleForecast}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    showForecast
                      ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>Prognose</span>
                </button>
              )}

              {hasVisibleVersions && (
                <button
                  type="button"
                  aria-pressed={showVersions}
                  onClick={onToggleVersions}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    showVersions
                      ? 'border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-tertiary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Neue Versionen</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main interactive chart canvas */}
      <div
        ref={containerRef}
        className="relative mt-5 select-none"
        style={{ touchAction: 'pan-y' }}
        onPointerMove={(e) => handlePointer(e.clientX)}
        onPointerDown={(e) => handlePointer(e.clientX)}
        onPointerLeave={() => {
          setHoverIdx(null);
          setHoverForecast(false);
        }}
        onPointerCancel={() => {
          setHoverIdx(null);
          setHoverForecast(false);
        }}
      >
        {series.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[var(--border-default)] text-sm text-[var(--text-secondary)]">
            Noch keine Verlaufsdaten für diesen Filter vorhanden.
          </div>
        ) : (
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={
              chartMode === 'cumulative'
                ? 'Kumulierter Download-Verlauf über Zeit'
                : chartMode === 'daily'
                ? 'Download-Zuwachs nach Zeitraum'
                : 'Download-Vergleich aller Plugins ab Veröffentlichungsdatum'
            }
            className="block w-full overflow-visible"
          >
            <defs>
              <linearGradient id={`area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-gain)" stopOpacity="0.16" />
                <stop offset="100%" stopColor="var(--accent-gain)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Sparse horizontal gridlines + Y-axis labels */}
            {yMetrics.ticks.map((tick) => {
              const y = toY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    fill="var(--text-tertiary)"
                    fontSize="11"
                    className="tabular-nums"
                  >
                    {formatNumber(tick)}
                  </text>
                </g>
              );
            })}

            {/* MODE 1A: CUMULATIVE SINGLE LINE + OPTIONAL FORECAST */}
            {chartMode === 'cumulative' && !isSplitCumulative && (
              <g>
                <path d={cumulativePaths.area} fill={`url(#area-${gradientId})`} />
                <path
                  d={cumulativePaths.line}
                  fill="none"
                  stroke="var(--accent-gain)"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Dashed Forecast Continuation */}
                {isForecastVisible && analytics.forecast && series.length > 0 && (
                  <g>
                    <line
                      x1={toSeriesX(series.length - 1)}
                      y1={toY(series[series.length - 1].downloads)}
                      x2={forecastEndX}
                      y2={toY(analytics.forecast.targetDownloads)}
                      stroke="var(--accent-gain)"
                      strokeWidth="1.75"
                      strokeDasharray="5 4"
                      strokeOpacity={hoverForecast ? 0.95 : 0.65}
                    />
                    <circle
                      cx={forecastEndX}
                      cy={toY(analytics.forecast.targetDownloads)}
                      r={hoverForecast ? 5 : 4}
                      fill="var(--bg-canvas)"
                      stroke="var(--accent-gain)"
                      strokeWidth="2"
                    />
                    <text
                      x={forecastEndX + 8}
                      y={toY(analytics.forecast.targetDownloads) + 4}
                      textAnchor="start"
                      fill="var(--accent-gain)"
                      fontSize="11"
                      fontWeight="600"
                      className="tabular-nums"
                    >
                      {formatNumber(analytics.forecast.targetDownloads)}
                    </text>
                  </g>
                )}

                {hoverIdx === null && !hoverForecast && series.length > 0 && (
                  <circle
                    cx={toSeriesX(series.length - 1)}
                    cy={toY(series[series.length - 1].downloads)}
                    r="3.5"
                    fill="var(--accent-gain)"
                    stroke="var(--bg-canvas)"
                    strokeWidth="2"
                  />
                )}

                {hoverIdx !== null && series[hoverIdx] && (
                  <g>
                    <line
                      x1={toSeriesX(hoverIdx)}
                      x2={toSeriesX(hoverIdx)}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="var(--chart-crosshair)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={toSeriesX(hoverIdx)}
                      cy={toY(series[hoverIdx].downloads)}
                      r="5.5"
                      fill="var(--accent-gain)"
                      stroke="var(--bg-canvas)"
                      strokeWidth="2.5"
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 1B: CUMULATIVE SPLIT BY PLUGIN */}
            {isSplitCumulative && (
              <g>
                {splitSeries.map((s) => {
                  if (s.points.length === 0) return null;
                  const d = s.points
                    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${toSeriesX(idx).toFixed(1)},${toY(pt.downloads).toFixed(1)}`)
                    .join(' ');
                  const last = s.points[s.points.length - 1];
                  return (
                    <g key={s.pluginId}>
                      <path
                        d={d}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx={toSeriesX(s.points.length - 1)}
                        cy={toY(last.downloads)}
                        r="3"
                        fill={s.color}
                      />
                    </g>
                  );
                })}

                {splitEndLabels.map((lbl) => (
                  <text
                    key={lbl.pluginId}
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="start"
                    fill={lbl.color}
                    stroke="var(--bg-canvas)"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {lbl.name}
                  </text>
                ))}

                {hoverIdx !== null && series[hoverIdx] && (
                  <g>
                    <line
                      x1={toSeriesX(hoverIdx)}
                      x2={toSeriesX(hoverIdx)}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="var(--chart-crosshair)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    {splitSeries.map((s) => {
                      const pt = s.points[hoverIdx];
                      if (!pt) return null;
                      return (
                        <circle
                          key={s.pluginId}
                          cx={toSeriesX(hoverIdx)}
                          cy={toY(pt.downloads)}
                          r="4"
                          fill={s.color}
                          stroke="var(--bg-canvas)"
                          strokeWidth="2"
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: DAILY / WEEKLY / MONTHLY BARS */}
            {chartMode === 'daily' && (
              <g>
                {deltaBuckets.map((bucket, idx) => {
                  const x = toBucketX(idx);
                  const yZero = toY(0);
                  const isHovered = hoverIdx === idx;

                  if (isStackedDaily && bucket.byPlugin.length > 0) {
                    let runningBottom = 0;
                    return (
                      <g key={bucket.key}>
                        {bucket.byPlugin.map((seg) => {
                          if (seg.delta <= 0) return null;
                          const yBottom = toY(runningBottom);
                          const yTop = toY(runningBottom + seg.delta);
                          const segH = Math.max(1, yBottom - yTop);
                          runningBottom += seg.delta;
                          return (
                            <rect
                              key={`${bucket.key}-${seg.pluginId}`}
                              x={x - activeBarWidth / 2}
                              y={yTop}
                              width={activeBarWidth}
                              height={segH}
                              rx={1.5}
                              fill={seg.color}
                              fillOpacity={isHovered ? 0.98 : hoverIdx !== null ? 0.34 : 0.88}
                            />
                          );
                        })}
                      </g>
                    );
                  }

                  const yVal = toY(bucket.delta);
                  const barH = Math.max(0, yZero - yVal);
                  return (
                    <g key={bucket.key}>
                      <rect
                        x={x - activeBarWidth / 2}
                        y={yVal}
                        width={activeBarWidth}
                        height={barH}
                        rx={Math.min(3.5, activeBarWidth / 2)}
                        fill="var(--accent-gain)"
                        fillOpacity={
                          isHovered
                            ? 0.94
                            : bucket.isPartial
                            ? 0.24
                            : hoverIdx !== null
                            ? 0.22
                            : 0.42
                        }
                        stroke={bucket.isPartial ? 'var(--accent-gain)' : 'none'}
                        strokeDasharray={bucket.isPartial ? '3 2' : undefined}
                        strokeWidth={bucket.isPartial ? 1 : 0}
                      />
                    </g>
                  );
                })}

                {granularity === 'day' && !isStackedDaily && dailyAvgPath && (
                  <path
                    d={dailyAvgPath}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.85"
                  />
                )}

                {hoverIdx !== null && deltaBuckets[hoverIdx] && (
                  <g>
                    <line
                      x1={toBucketX(hoverIdx)}
                      x2={toBucketX(hoverIdx)}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="var(--chart-crosshair)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    {granularity === 'day' && !isStackedDaily && (
                      <circle
                        cx={toBucketX(hoverIdx)}
                        cy={toY(deltaBuckets[hoverIdx].rollingAvg)}
                        r="4"
                        fill="var(--text-primary)"
                        stroke="var(--bg-canvas)"
                        strokeWidth="2"
                      />
                    )}
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: NORMALIZED SINCE LAUNCH COMPARISON */}
            {chartMode === 'launch' && (
              <g>
                {launchSeries.map((s) => {
                  if (s.points.length === 0) return null;
                  const isHighlighted =
                    analytics.scope === 'all' || analytics.scope === s.pluginId;
                  const d = s.points
                    .map((pt, i) => {
                      const x = toLaunchX(pt.dayIndex);
                      const y = toY(pt.downloads);
                      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  const last = s.points[s.points.length - 1];

                  return (
                    <g key={s.pluginId} opacity={isHighlighted ? 1 : 0.26}>
                      <path
                        d={d}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={isHighlighted ? 2.25 : 1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx={toLaunchX(last.dayIndex)}
                        cy={toY(last.downloads)}
                        r="3"
                        fill={s.color}
                      />
                    </g>
                  );
                })}

                {launchLabels.map((lbl) => {
                  const isHighlighted =
                    analytics.scope === 'all' || analytics.scope === lbl.pluginId;
                  return (
                    <text
                      key={lbl.pluginId}
                      x={lbl.x}
                      y={lbl.y}
                      textAnchor={lbl.anchor}
                      fill={lbl.color}
                      stroke="var(--bg-canvas)"
                      strokeWidth="4"
                      strokeLinejoin="round"
                      paintOrder="stroke"
                      fontSize="11.5"
                      fontWeight={isHighlighted ? 600 : 400}
                      opacity={isHighlighted ? 1 : 0.45}
                    >
                      {lbl.name}
                    </text>
                  );
                })}

                {hoverIdx !== null && (
                  <g>
                    <line
                      x1={toLaunchX(hoverIdx)}
                      x2={toLaunchX(hoverIdx)}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="var(--chart-crosshair)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    {launchSeries.map((s) => {
                      const pt = s.points[hoverIdx];
                      if (!pt) return null;
                      const isHighlighted =
                        analytics.scope === 'all' || analytics.scope === s.pluginId;
                      return (
                        <circle
                          key={s.pluginId}
                          cx={toLaunchX(pt.dayIndex)}
                          cy={toY(pt.downloads)}
                          r={isHighlighted ? 4.5 : 3}
                          fill={s.color}
                          stroke="var(--bg-canvas)"
                          strokeWidth="2"
                          opacity={isHighlighted ? 1 : 0.4}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* Clean Top-Rail Version Release Flags (daily + cumulative) */}
            {showTopVersionRail && versionFlags.length > 0 && (
              <g>
                {versionFlags.map((flag) => {
                  const pillTop = 4;
                  const pillH = 18;
                  const stemStartY = pillTop + pillH;
                  const stemEndY = Math.max(stemStartY + 2, flag.targetY - 4);
                  const primaryColor = flag.colors[0] ?? 'var(--text-secondary)';
                  const dotCenterY = pillTop + pillH / 2;

                  return (
                    <g key={flag.key}>
                      <line
                        x1={flag.x}
                        x2={flag.x}
                        y1={stemStartY}
                        y2={stemEndY}
                        stroke={flag.isFocused ? 'var(--text-primary)' : 'var(--border-default)'}
                        strokeWidth={flag.isFocused ? '1.25' : '1'}
                        strokeDasharray="2 3"
                        strokeOpacity={flag.isFocused ? 0.9 : 0.75}
                      />
                      {chartMode === 'cumulative' ? (
                        <circle
                          cx={flag.x}
                          cy={flag.targetY}
                          r={flag.isFocused ? 4.5 : 3}
                          fill={primaryColor}
                          stroke="var(--bg-canvas)"
                          strokeWidth="1.5"
                        />
                      ) : (
                        <line
                          x1={flag.x - Math.min(6, activeBarWidth / 2)}
                          x2={flag.x + Math.min(6, activeBarWidth / 2)}
                          y1={Math.max(stemStartY + 2, flag.targetY - 2)}
                          y2={Math.max(stemStartY + 2, flag.targetY - 2)}
                          stroke={primaryColor}
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      )}
                      <rect
                        x={flag.pillX}
                        y={pillTop}
                        width={flag.pillWidth}
                        height={pillH}
                        rx="5"
                        fill={flag.isFocused ? 'var(--text-primary)' : 'var(--bg-card)'}
                        stroke={flag.isFocused ? 'var(--text-primary)' : 'var(--border-default)'}
                        strokeWidth="1"
                      />
                      {flag.colors.map((dotColor, dotIdx) => (
                        <circle
                          key={`${flag.key}-dot-${dotIdx}`}
                          cx={
                            flag.showLabel
                              ? flag.pillX + 8 + dotIdx * 6
                              : flag.pillX +
                                flag.pillWidth / 2 +
                                (dotIdx - (flag.colors.length - 1) / 2) * 5.5
                          }
                          cy={dotCenterY}
                          r="2.4"
                          fill={dotColor}
                        />
                      ))}
                      {flag.showLabel && (
                        <text
                          x={flag.pillX + 8 + flag.colors.length * 6 + 3}
                          y={pillTop + 12.5}
                          textAnchor="start"
                          fill={flag.isFocused ? 'var(--bg-canvas)' : 'var(--text-secondary)'}
                          fontSize="10"
                          fontWeight="500"
                          className="tabular-nums"
                        >
                          {flag.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* X-axis labels */}
            {xTickIndices.map((idx) => {
              const x =
                chartMode === 'launch'
                  ? toLaunchX(idx)
                  : chartMode === 'daily'
                  ? toBucketX(idx)
                  : toSeriesX(idx);
              const label =
                chartMode === 'launch'
                  ? `Tag ${idx}`
                  : chartMode === 'daily'
                  ? deltaBuckets[idx]?.label ?? ''
                  : series[idx]
                  ? formatDateShort(series[idx].date)
                  : '';
              const anchor =
                idx === xTickIndices[0]
                  ? 'start'
                  : idx === xTickIndices[xTickIndices.length - 1] && !isForecastVisible
                  ? 'end'
                  : 'middle';
              return (
                <text
                  key={idx}
                  x={x}
                  y={height - 6}
                  textAnchor={anchor}
                  fill="var(--text-tertiary)"
                  fontSize="11"
                  className="tabular-nums"
                >
                  {label}
                </text>
              );
            })}

            {isForecastVisible && analytics.forecast && (
              <text
                x={forecastEndX}
                y={height - 6}
                textAnchor="end"
                fill="var(--accent-gain)"
                fontSize="11"
                fontWeight="500"
                className="tabular-nums"
              >
                {formatDateShort(analytics.forecast.estimatedDate)}
              </text>
            )}
          </svg>
        )}
      </div>

      {/* Bottom control strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-5">
        {chartMode === 'launch' ? (
          <div className="text-xs text-[var(--text-tertiary)]">
            Alle Plugins starten gemeinsam bei Tag 0 ihrer ersten Statistik
          </div>
        ) : (
          <div role="group" aria-label="Zeitraum auswählen" className="flex items-center gap-1">
            {TIMEFRAME_OPTIONS.map((opt) => {
              const active = timeframe === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeTimeframe(opt.key)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-tertiary)]">
          {chartMode === 'daily' && granularity === 'day' && !isStackedDaily && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[2px] w-3.5 rounded-full bg-[var(--text-primary)] opacity-85" />
              <span>7-Tage-Ø</span>
            </span>
          )}
          {isStackedDaily && (
            <div className="flex flex-wrap items-center gap-3">
              {splitSeries.map((s) => (
                <span key={s.pluginId} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.name}</span>
                </span>
              ))}
            </div>
          )}
          {spanText && chartMode !== 'launch' && (
            <span className="tabular-nums">{spanText}</span>
          )}
        </div>
      </div>
    </section>
  );
}
