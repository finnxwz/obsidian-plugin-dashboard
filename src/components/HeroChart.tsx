import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  ChartMode,
  DashboardAnalytics,
  TimeframeKey,
} from '../types/stats';
import { TIMEFRAME_OPTIONS } from '../utils/analytics';
import {
  formatDateFull,
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatSignedNumber,
  formatSignedPercent,
  formatWeekdayDate,
} from '../utils/format';

interface HeroChartProps {
  analytics: DashboardAnalytics;
  timeframe: TimeframeKey;
  onChangeTimeframe: (tf: TimeframeKey) => void;
  chartMode: ChartMode;
  onChangeChartMode: (mode: ChartMode) => void;
}

const CHART_MODES: Array<{ key: ChartMode; label: string }> = [
  { key: 'cumulative', label: 'Gesamt' },
  { key: 'daily', label: 'Zuwachs' },
  { key: 'launch', label: 'Seit Launch' },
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
}: HeroChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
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

  // Reset scrub state when dataset slice or mode changes
  useEffect(() => {
    setHoverIdx(null);
  }, [analytics.scope, timeframe, chartMode]);

  const series = analytics.filteredSeries;
  const launchSeries = analytics.launchSeries;
  const isCompact = width < 540;
  const height = isCompact ? 236 : 292;
  const padTop = 18;
  const padBottom = 30;
  const padLeft = isCompact ? 38 : 48;
  const padRight = chartMode === 'launch' ? (isCompact ? 78 : 112) : 14;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(100, height - padTop - padBottom);

  // Max day index for "Seit Launch" mode
  const maxLaunchDay = useMemo(() => {
    return launchSeries.reduce((max, s) => Math.max(max, s.points.length - 1), 1);
  }, [launchSeries]);

  // Compute Y scales per mode
  const yMetrics = useMemo(() => {
    if (chartMode === 'cumulative') {
      const values = series.map((p) => p.downloads);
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
      const values = series.map((p) => Math.max(p.dailyDelta, p.rollingAvg7d));
      const rawMax = values.length ? Math.max(...values, 4) : 4;
      const ticks = computeNiceTicks(0, rawMax * 1.08, 4);
      return {
        min: 0, // Bar charts strictly start at zero
        max: ticks[ticks.length - 1],
        ticks,
      };
    }

    // Launch comparison
    const allVals = launchSeries.flatMap((s) => s.points.map((p) => p.downloads));
    const rawMax = allVals.length ? Math.max(...allVals, 10) : 10;
    const ticks = computeNiceTicks(0, rawMax * 1.06, 4);
    return {
      min: 0,
      max: ticks[ticks.length - 1],
      ticks,
    };
  }, [chartMode, series, launchSeries, timeframe]);

  const toY = (val: number) => {
    const span = Math.max(1, yMetrics.max - yMetrics.min);
    const ratio = (val - yMetrics.min) / span;
    return padTop + plotH - ratio * plotH;
  };

  const toSeriesX = (idx: number) => {
    if (series.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (series.length - 1)) * plotW;
  };

  const toLaunchX = (dayIndex: number) => {
    if (maxLaunchDay <= 0) return padLeft;
    return padLeft + (dayIndex / maxLaunchDay) * plotW;
  };

  // Cumulative line & area paths
  const cumulativePaths = useMemo(() => {
    if (chartMode !== 'cumulative' || series.length === 0) {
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
  }, [chartMode, series, width, height, yMetrics]);

  // 7-day moving average line in daily mode
  const dailyAvgPath = useMemo(() => {
    if (chartMode !== 'daily' || series.length === 0) return '';
    return series
      .map((pt, idx) => {
        const x = toSeriesX(idx);
        const y = toY(pt.rollingAvg7d);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartMode, series, width, height, yMetrics]);

  // Direct end-labels: place shorter series cleanly ABOVE their endpoint to avoid crossing longer curves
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
        // Check whether another series passes right across the area immediately to the right of this dot
        const lookaheadStart = last.dayIndex + 1;
        const lookaheadEnd = Math.min(maxLaunchDay, last.dayIndex + Math.max(4, Math.round(maxLaunchDay * 0.14)));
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
    const minGap = 17;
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

  // Sparse X-axis tick indices
  const xTickIndices = useMemo(() => {
    if (chartMode === 'launch') {
      const steps = isCompact ? 3 : 5;
      const indices: number[] = [];
      for (let i = 0; i <= steps; i++) {
        indices.push(Math.round((i / steps) * maxLaunchDay));
      }
      return Array.from(new Set(indices));
    }
    if (series.length <= 1) return [0];
    const desired = isCompact ? 3 : 5;
    const count = Math.min(desired, series.length);
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      out.push(Math.round((i / (count - 1)) * (series.length - 1)));
    }
    return Array.from(new Set(out));
  }, [chartMode, series.length, maxLaunchDay, isCompact]);

  // Pointer scrubbing handler (mouse + touch)
  const handlePointer = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left - padLeft;
    const ratio = Math.min(1, Math.max(0, relX / plotW));

    if (chartMode === 'launch') {
      const idx = Math.round(ratio * maxLaunchDay);
      setHoverIdx(idx);
    } else if (series.length > 0) {
      const idx = Math.round(ratio * (series.length - 1));
      setHoverIdx(idx);
    }
  };

  // Hero numbers (dynamically driven by scrubbing — Trade Republic signature!)
  const scrubbedPoint =
    chartMode !== 'launch' && hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;

  let heroPrimaryValue = formatNumber(analytics.currentDownloads);
  let heroDeltaValue: string | null = null;
  let heroDeltaPositive = true;
  let heroContextLabel = analytics.timeframeLabel;

  if (chartMode === 'cumulative') {
    if (scrubbedPoint) {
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
        heroContextLabel = `${formatWeekdayDate(scrubbedPoint.date)} · ${formatSignedNumber(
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
    if (scrubbedPoint) {
      heroPrimaryValue = formatSignedNumber(scrubbedPoint.dailyDelta);
      heroDeltaPositive = scrubbedPoint.dailyDelta > 0;
      heroDeltaValue = `7-Tage-Ø ${formatDecimal(scrubbedPoint.rollingAvg7d)} / Tag`;
      heroContextLabel = `${formatWeekdayDate(scrubbedPoint.date)} · Gesamt ${formatNumber(
        scrubbedPoint.downloads
      )}`;
    } else {
      const totalPeriodGain = series.reduce((acc, p) => acc + p.dailyDelta, 0);
      heroPrimaryValue = formatSignedNumber(totalPeriodGain);
      heroDeltaPositive = totalPeriodGain > 0;
      heroDeltaValue = `Ø ${formatDecimal(analytics.avgPerDayPeriod)} / Tag`;
      heroContextLabel = `Neue Downloads · ${analytics.timeframeLabel}`;
    }
  } else {
    // Seit Launch mode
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

  // Launch hover values at Day hoverIdx
  const launchHoverBreakdown = useMemo(() => {
    if (chartMode !== 'launch' || hoverIdx === null) return [];
    return launchSeries
      .map((s) => {
        const pt = s.points[hoverIdx];
        return {
          pluginId: s.pluginId,
          name: s.name,
          color: s.color,
          downloads: pt ? pt.downloads : null,
          date: pt ? pt.date : null,
        };
      })
      .sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1));
  }, [chartMode, hoverIdx, launchSeries]);

  const activeBarWidth =
    series.length > 0
      ? Math.max(2, Math.min(18, (plotW / Math.max(1, series.length)) * 0.62))
      : 8;

  const spanText =
    series.length >= 2
      ? `${formatDateShort(series[0].date)} – ${formatDateFull(series[series.length - 1].date)}`
      : series.length === 1
      ? formatDateFull(series[0].date)
      : '';

  return (
    <section aria-label="Download-Verlauf" className="pt-6 pb-2 sm:pt-8">
      {/* Top scope header + mode selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-medium text-[var(--text-secondary)]">
              {analytics.activePlugin
                ? `${analytics.activePlugin.name} · Downloads`
                : 'Alle Plugins · Gesamt-Downloads'}
            </h1>
          </div>

          {/* Giant Trade Republic Hero Figure */}
          <div className="mt-1 flex items-baseline gap-3">
            <span className="tabular-nums text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[48px]">
              {heroPrimaryValue}
            </span>
            {chartMode === 'daily' && !scrubbedPoint && (
              <span className="text-sm font-medium text-[var(--text-tertiary)]">
                Downloads
              </span>
            )}
          </div>

          {/* Live delta & context line */}
          <div className="mt-1.5 flex min-h-[22px] flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
            {chartMode === 'launch' && hoverIdx !== null ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {launchHoverBreakdown.map((item) => (
                  <span key={item.pluginId} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      {item.downloads !== null ? formatNumber(item.downloads) : '–'}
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
              </>
            )}
          </div>

          {analytics.activePlugin?.description && (
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--text-tertiary)]">
              {analytics.activePlugin.description}
            </p>
          )}
        </div>

        {/* Chart mode segmented control */}
        <div
          role="tablist"
          aria-label="Diagramm-Ansicht"
          className="inline-flex self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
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
      </div>

      {/* Main interactive chart canvas */}
      <div
        ref={containerRef}
        className="relative mt-5 select-none"
        style={{ touchAction: 'pan-y' }}
        onPointerMove={(e) => handlePointer(e.clientX)}
        onPointerDown={(e) => handlePointer(e.clientX)}
        onPointerLeave={() => setHoverIdx(null)}
        onPointerCancel={() => setHoverIdx(null)}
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
                ? 'Tägliche Downloads mit 7-Tage-Durchschnitt'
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

            {/* MODE 1: CUMULATIVE LINE + AREA */}
            {chartMode === 'cumulative' && (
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

                {/* Subtle end dot when not scrubbing */}
                {hoverIdx === null && series.length > 0 && (
                  <circle
                    cx={toSeriesX(series.length - 1)}
                    cy={toY(series[series.length - 1].downloads)}
                    r="3.5"
                    fill="var(--accent-gain)"
                    stroke="var(--bg-canvas)"
                    strokeWidth="2"
                  />
                )}

                {/* Scrubbing crosshair + glowing active dot */}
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

            {/* MODE 2: DAILY BARS (0-baseline) + 7D ROLLING AVERAGE */}
            {chartMode === 'daily' && (
              <g>
                {series.map((pt, idx) => {
                  const x = toSeriesX(idx);
                  const yZero = toY(0);
                  const yVal = toY(pt.dailyDelta);
                  const barH = Math.max(0, yZero - yVal);
                  const isHovered = hoverIdx === idx;

                  return (
                    <rect
                      key={`${pt.date}-${idx}`}
                      x={x - activeBarWidth / 2}
                      y={yVal}
                      width={activeBarWidth}
                      height={barH}
                      rx={Math.min(3, activeBarWidth / 2)}
                      fill="var(--accent-gain)"
                      fillOpacity={isHovered ? 0.92 : hoverIdx !== null ? 0.22 : 0.36}
                    />
                  );
                })}

                <path
                  d={dailyAvgPath}
                  fill="none"
                  stroke="var(--text-primary)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.85"
                />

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
                      cy={toY(series[hoverIdx].rollingAvg7d)}
                      r="4"
                      fill="var(--text-primary)"
                      stroke="var(--bg-canvas)"
                      strokeWidth="2"
                    />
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

                {/* Direct end-of-line labels with subtle canvas halo so curves never obscure text */}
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

                {/* Scrubbing crosshair across Day X */}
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

            {/* X-axis labels */}
            {xTickIndices.map((idx) => {
              const x = chartMode === 'launch' ? toLaunchX(idx) : toSeriesX(idx);
              const label =
                chartMode === 'launch'
                  ? `Tag ${idx}`
                  : series[idx]
                  ? formatDateShort(series[idx].date)
                  : '';
              const anchor =
                idx === xTickIndices[0]
                  ? 'start'
                  : idx === xTickIndices[xTickIndices.length - 1]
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
          </svg>
        )}
      </div>

      {/* Bottom Trade Republic timeframe bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-5">
        {chartMode !== 'launch' ? (
          <div className="flex items-center gap-1" role="group" aria-label="Zeitraum">
            {TIMEFRAME_OPTIONS.map((option) => {
              const isActive = timeframe === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => onChangeTimeframe(option.key)}
                  aria-pressed={isActive}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                    isActive
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-[var(--text-secondary)]">
            Alle Plugins starten am jeweiligen Tag ihrer ersten Statistik (Tag&nbsp;0).
          </div>
        )}

        <div className="flex items-center gap-4 text-xs text-[var(--text-tertiary)]">
          {chartMode === 'daily' && (
            <span className="inline-flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-gain)]/45" />
                Täglich
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 rounded-full bg-[var(--text-primary)]" />
                7-Tage-Ø
              </span>
            </span>
          )}
          {chartMode !== 'launch' && spanText && (
            <span className="tabular-nums">{spanText}</span>
          )}
        </div>
      </div>
    </section>
  );
}
