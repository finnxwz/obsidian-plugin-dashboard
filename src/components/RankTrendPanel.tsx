import { ArrowUpRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DashboardAnalytics } from '../types/stats';
import {
  formatDateFull,
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatSignedNumber,
  formatWeekdayDate,
} from '../utils/format';

interface RankTrendPanelProps {
  analytics: DashboardAnalytics;
}

export function RankTrendPanel({ analytics }: RankTrendPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const nextW = Math.round(el.getBoundingClientRect().width);
      if (nextW > 0) setWidth(nextW);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setHoverIdx(null);
  }, [analytics.scope]);

  const points = analytics.rankHistory;
  const plugin = analytics.activePlugin;
  const height = 204;
  const padTop = 18;
  const padBottom = 26;
  const padLeft = 56;
  const padRight = 14;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);

  const bounds = useMemo(() => {
    if (points.length === 0) return { bestRank: 1, worstRank: 10000, ticks: [1, 5000, 10000] };
    const ranks = points.map((p) => p.rank);
    const minRank = Math.min(...ranks);
    const maxRank = Math.max(...ranks);
    const span = Math.max(40, maxRank - minRank);
    const bestRank = Math.max(1, Math.floor((minRank - span * 0.1) / 50) * 50);
    const worstRank = Math.ceil((maxRank + span * 0.1) / 50) * 50;
    const midRank = Math.round((bestRank + worstRank) / 2);
    return {
      bestRank,
      worstRank,
      ticks: [bestRank, midRank, worstRank],
    };
  }, [points]);

  const toY = (rank: number) => {
    const span = Math.max(1, bounds.worstRank - bounds.bestRank);
    const ratio = (rank - bounds.bestRank) / span;
    return padTop + ratio * plotH;
  };

  const toX = (idx: number) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    return points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(pt.rank).toFixed(1)}`)
      .join(' ');
  }, [points, width, bounds]);

  const hovered = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const rankDelta = analytics.rankChangeSinceStart;

  const avgSinceLaunch =
    analytics.activeDaysCount > 0 ? analytics.currentDownloads / analytics.activeDaysCount : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Rang-Entwicklung im Obsidian-Ökosystem
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
            {hovered ? (
              <span className="tabular-nums text-[var(--text-primary)]">
                {formatWeekdayDate(hovered.date)}: Platz #{formatNumber(hovered.rank)} von{' '}
                {formatNumber(hovered.totalPlugins)} Plugins
              </span>
            ) : rankDelta !== null ? (
              <span className="tabular-nums">
                {rankDelta >= 0 ? 'Aufstieg um ' : 'Veränderung: '}
                <strong
                  className={
                    rankDelta >= 0
                      ? 'font-semibold text-[var(--accent-gain)]'
                      : 'font-semibold text-[var(--text-primary)]'
                  }
                >
                  {formatSignedNumber(rankDelta)} Plätze
                </strong>{' '}
                seit Veröffentlichung ({firstPoint ? `#${formatNumber(firstPoint.rank)}` : ''} →{' '}
                {lastPoint ? `#${formatNumber(lastPoint.rank)}` : ''})
              </span>
            ) : (
              'Täglicher Rang im gesamten Community-Verzeichnis'
            )}
          </p>
        </div>

        {plugin && (
          <a
            href={`https://github.com/${plugin.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <span>{plugin.repo}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:p-5">
        <div
          ref={containerRef}
          className="select-none"
          style={{ touchAction: 'pan-y' }}
          onPointerMove={(e) => {
            const el = containerRef.current;
            if (!el || points.length === 0) return;
            const rect = el.getBoundingClientRect();
            const relX = e.clientX - rect.left - padLeft;
            const ratio = Math.min(1, Math.max(0, relX / plotW));
            setHoverIdx(Math.round(ratio * (points.length - 1)));
          }}
          onPointerDown={(e) => {
            const el = containerRef.current;
            if (!el || points.length === 0) return;
            const rect = el.getBoundingClientRect();
            const relX = e.clientX - rect.left - padLeft;
            const ratio = Math.min(1, Math.max(0, relX / plotW));
            setHoverIdx(Math.round(ratio * (points.length - 1)));
          }}
          onPointerLeave={() => setHoverIdx(null)}
        >
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Entwicklung des Ökosystem-Rangs über Zeit"
            className="block w-full overflow-visible"
          >
            {bounds.ticks.map((tick) => {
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
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="var(--text-tertiary)"
                    fontSize="11"
                    className="tabular-nums"
                  >
                    #{formatNumber(tick)}
                  </text>
                </g>
              );
            })}

            <path
              d={linePath}
              fill="none"
              stroke="var(--text-primary)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {hovered && hoverIdx !== null && (
              <g>
                <line
                  x1={toX(hoverIdx)}
                  x2={toX(hoverIdx)}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke="var(--chart-crosshair)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={toX(hoverIdx)}
                  cy={toY(hovered.rank)}
                  r="4.5"
                  fill="var(--text-primary)"
                  stroke="var(--bg-canvas)"
                  strokeWidth="2"
                />
              </g>
            )}

            {points.length >= 2 && (
              <>
                <text
                  x={padLeft}
                  y={height - 5}
                  textAnchor="start"
                  fill="var(--text-tertiary)"
                  fontSize="11"
                  className="tabular-nums"
                >
                  {formatDateShort(points[0].date)}
                </text>
                <text
                  x={width - padRight}
                  y={height - 5}
                  textAnchor="end"
                  fill="var(--text-tertiary)"
                  fontSize="11"
                  className="tabular-nums"
                >
                  {formatDateShort(points[points.length - 1].date)}
                </text>
              </>
            )}
          </svg>
        </div>

        {plugin && (
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-xs">
            <div>
              <div className="text-[var(--text-tertiary)]">Erste Statistik</div>
              <div className="mt-0.5 tabular-nums font-medium text-[var(--text-primary)]">
                {formatDateFull(plugin.firstSeen)}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-tertiary)]">Tage gelistet</div>
              <div className="mt-0.5 tabular-nums font-medium text-[var(--text-primary)]">
                {formatNumber(analytics.activeDaysCount)} Tage
              </div>
            </div>
            <div>
              <div className="text-[var(--text-tertiary)]">Ø seit Start</div>
              <div className="mt-0.5 tabular-nums font-medium text-[var(--text-primary)]">
                {formatDecimal(avgSinceLaunch)} / Tag
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
