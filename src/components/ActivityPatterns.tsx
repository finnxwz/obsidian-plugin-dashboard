import { useMemo, useState } from 'react';
import type { DashboardAnalytics, HeatmapDay } from '../types/stats';
import {
  formatDecimal,
  formatMonthShort,
  formatNumber,
  formatWeekdayDate,
} from '../utils/format';

interface ActivityPatternsProps {
  analytics: DashboardAnalytics;
}

const HEATMAP_LEVEL_VARS: Record<HeatmapDay['level'], string> = {
  0: 'var(--heatmap-0)',
  1: 'var(--heatmap-1)',
  2: 'var(--heatmap-2)',
  3: 'var(--heatmap-3)',
  4: 'var(--heatmap-4)',
};

export function ActivityPatterns({ analytics }: ActivityPatternsProps) {
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);
  const [pinnedDay, setPinnedDay] = useState<HeatmapDay | null>(null);

  const inspectedDay = hoveredDay ?? pinnedDay;

  const weeks = useMemo(() => {
    const out: HeatmapDay[][] = [];
    for (let i = 0; i < analytics.heatmapDays.length; i += 7) {
      out.push(analytics.heatmapDays.slice(i, i + 7));
    }
    return out;
  }, [analytics.heatmapDays]);

  const monthMarkers = useMemo(() => {
    const markers: Array<{ weekIdx: number; label: string }> = [];
    let lastMonthKey = '';
    weeks.forEach((week, idx) => {
      const representative =
        week.find((d) => d.date.endsWith('-01')) || (idx === 0 ? week[0] : null);
      if (!representative) return;
      const monthKey = representative.date.slice(0, 7);
      if (monthKey !== lastMonthKey) {
        const prev = markers[markers.length - 1];
        if (!prev || idx - prev.weekIdx >= 2) {
          markers.push({ weekIdx: idx, label: formatMonthShort(representative.date) });
          lastMonthKey = monthKey;
        }
      }
    });
    return markers;
  }, [weeks]);

  const peakWeekday = useMemo(
    () => analytics.weekdays.find((w) => w.isPeak) ?? null,
    [analytics.weekdays]
  );

  const maxWeekdayAvg = useMemo(
    () => Math.max(...analytics.weekdays.map((w) => w.averageDownloads), 0.1),
    [analytics.weekdays]
  );

  const activeNonZeroDays = useMemo(
    () => analytics.completedSeries.filter((p) => p.dailyDelta > 0).length,
    [analytics.completedSeries]
  );

  const strongestDayDate = useMemo(() => {
    let bestDate: string | null = null;
    let bestDelta = 0;
    for (const day of analytics.heatmapDays) {
      if (!day.inScope || day.delta <= 0) continue;
      if (day.delta >= bestDelta) {
        bestDelta = day.delta;
        bestDate = day.date;
      }
    }
    return bestDate;
  }, [analytics.heatmapDays]);

  const cellSize = weeks.length <= 14 ? 22 : weeks.length <= 28 ? 16 : 13;
  const cellGap = weeks.length <= 14 ? 4 : 3;
  const colStride = cellSize + cellGap;

  return (
    <section
      aria-label="Aktivitätsmuster"
      className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-12 lg:items-stretch"
    >
      {/* Left: GitHub-style Download Calendar Heatmap */}
      <div className="flex flex-col lg:col-span-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Download-Aktivität
            </h2>
            <p className="mt-0.5 min-h-[18px] tabular-nums text-xs text-[var(--text-secondary)]">
              {inspectedDay ? (
                inspectedDay.inScope ? (
                  <>
                    <strong className="font-semibold text-[var(--text-primary)]">
                      {formatWeekdayDate(inspectedDay.date)}:
                    </strong>{' '}
                    +{formatNumber(inspectedDay.delta)}{' '}
                    {inspectedDay.delta === 1 ? 'Download' : 'Downloads'}
                    {inspectedDay.liveExtraDelta ? (
                      <span className="text-[var(--accent-gain)]">
                        {' '}
                        (+{formatNumber(inspectedDay.liveExtraDelta)} heute live)
                      </span>
                    ) : null}{' '}
                    (Gesamt {formatNumber(inspectedDay.cumulative)})
                    {strongestDayDate === inspectedDay.date && (
                      <span className="font-medium text-[var(--text-primary)]">
                        {' '}
                        · Stärkster Tag
                      </span>
                    )}
                  </>
                ) : (
                  <span>{formatWeekdayDate(inspectedDay.date)} · Außerhalb des Zeitraums</span>
                )
              ) : (
                <span>
                  {formatNumber(activeNonZeroDays)} von {formatNumber(analytics.activeDaysCount)}{' '}
                  Tagen mit neuen Downloads
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex flex-col">
              {/* Month header row */}
              <div className="mb-1.5 flex items-center pl-7 text-[11px] text-[var(--text-tertiary)]">
                <div className="relative h-4" style={{ width: `${weeks.length * colStride}px` }}>
                  {monthMarkers.map((m) => (
                    <span
                      key={`${m.weekIdx}-${m.label}`}
                      className="absolute top-0 whitespace-nowrap"
                      style={{ left: `${m.weekIdx * colStride}px` }}
                    >
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Grid: weekday labels + week columns */}
              <div className="flex items-start gap-2">
                <div
                  className="grid grid-rows-7 pr-0.5 text-[10.5px] text-[var(--text-tertiary)]"
                  style={{ gap: `${cellGap}px`, lineHeight: `${cellSize}px` }}
                >
                  <span>Mo</span>
                  <span>Di</span>
                  <span>Mi</span>
                  <span>Do</span>
                  <span>Fr</span>
                  <span>Sa</span>
                  <span>So</span>
                </div>

                <div
                  className="flex"
                  style={{ gap: `${cellGap}px` }}
                  onMouseLeave={() => setHoveredDay(null)}
                >
                  {weeks.map((week, wIdx) => (
                    <div
                      key={wIdx}
                      className="grid grid-rows-7"
                      style={{ gap: `${cellGap}px` }}
                    >
                      {week.map((day) => {
                        const isSelected = inspectedDay?.date === day.date;
                        const isStrongestDay = day.inScope && strongestDayDate === day.date;
                        const crownSize = Math.max(9, Math.round(cellSize * 0.62));
                        return (
                          <button
                            key={day.date}
                            type="button"
                            onMouseEnter={() => setHoveredDay(day)}
                            onFocus={() => setHoveredDay(day)}
                            onBlur={() => setHoveredDay(null)}
                            onClick={() =>
                              setPinnedDay((prev) => (prev?.date === day.date ? null : day))
                            }
                            aria-pressed={pinnedDay?.date === day.date}
                            aria-label={
                              day.inScope
                                ? `${formatWeekdayDate(day.date)}: ${day.delta} Downloads${
                                    isStrongestDay ? ', Stärkster Tag' : ''
                                  }`
                                : `${formatWeekdayDate(day.date)}: keine Daten`
                            }
                            style={{
                              width: `${cellSize}px`,
                              height: `${cellSize}px`,
                              backgroundColor: day.inScope
                                ? HEATMAP_LEVEL_VARS[day.level]
                                : 'transparent',
                            }}
                            className={`relative inline-flex items-center justify-center rounded-[4px] transition-transform duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                              day.inScope
                                ? 'border border-black/[0.05] dark:border-white/[0.06]'
                                : 'border border-dashed border-[var(--border-subtle)]/70 opacity-45'
                            } ${isSelected ? 'scale-110 ring-1 ring-[var(--text-primary)]' : ''}`}
                          >
                            {isStrongestDay && (
                              <svg
                                viewBox="0 0 16 16"
                                aria-hidden="true"
                                className="pointer-events-none block shrink-0 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                                style={{ width: `${crownSize}px`, height: `${crownSize}px` }}
                              >
                                <path
                                  fill="currentColor"
                                  d="M2.2 11.8h11.6l.9-6.2-3.4 2.4L8 3.4 4.7 8 1.3 5.6l.9 6.2Zm.5 1.4a.7.7 0 0 1 0-1.4h10.6a.7.7 0 0 1 0 1.4H2.7Z"
                                />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Heatmap legend */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-tertiary)]">
            <div className="flex items-center gap-3">
              <span>Tägliche Intensität (Quantile)</span>
              {strongestDayDate && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px]"
                    style={{ backgroundColor: 'var(--heatmap-4)' }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 text-white">
                      <path
                        fill="currentColor"
                        d="M2.2 11.8h11.6l.9-6.2-3.4 2.4L8 3.4 4.7 8 1.3 5.6l.9 6.2Zm.5 1.4a.7.7 0 0 1 0-1.4h10.6a.7.7 0 0 1 0 1.4H2.7Z"
                      />
                    </svg>
                  </span>
                  <span>Stärkster Tag</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span>Weniger</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  style={{ backgroundColor: HEATMAP_LEVEL_VARS[lvl] }}
                  className="h-3 w-3 rounded-[2.5px] border border-black/[0.05] dark:border-white/[0.06]"
                />
              ))}
              <span>Mehr</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Weekday Pattern Horizontal Bar Chart */}
      <div className="flex flex-col lg:col-span-5">
        <div className="pb-3">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Wochentags-Muster
          </h2>
          <p className="mt-0.5 min-h-[18px] text-xs text-[var(--text-tertiary)]">
            Durchschnittliche Downloads pro Wochentag (abgeschlossene Tage)
          </p>
        </div>

        <div className="flex flex-1 flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex flex-1 flex-col justify-between gap-2.5">
            {analytics.weekdays.map((bucket) => {
              const widthPct = Math.max(
                bucket.averageDownloads > 0 ? 4 : 0,
                (bucket.averageDownloads / maxWeekdayAvg) * 100
              );

              return (
                <div
                  key={bucket.weekdayIndex}
                  className="grid grid-cols-[2.5rem_1fr_4.5rem] items-center gap-3"
                >
                  <span
                    className={`text-xs ${
                      bucket.isPeak
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'font-medium text-[var(--text-secondary)]'
                    }`}
                  >
                    {bucket.shortLabel}
                  </span>

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: bucket.isPeak
                          ? 'var(--accent-gain)'
                          : 'var(--text-primary)',
                        opacity: bucket.isPeak ? 1 : 0.24,
                      }}
                    />
                  </div>

                  <span
                    className={`text-right tabular-nums text-xs ${
                      bucket.isPeak
                        ? 'font-semibold text-[var(--accent-gain)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {formatDecimal(bucket.averageDownloads)} / Tag
                  </span>
                </div>
              );
            })}
          </div>

          {peakWeekday && peakWeekday.averageDownloads > 0 && (
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
              Stärkster Tag:{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                {peakWeekday.label}
              </strong>{' '}
              mit durchschnittlich{' '}
              <strong className="tabular-nums font-semibold text-[var(--text-primary)]">
                {formatDecimal(peakWeekday.averageDownloads)} Downloads
              </strong>{' '}
              ({formatNumber(peakWeekday.totalDownloads)} gesamt).
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
