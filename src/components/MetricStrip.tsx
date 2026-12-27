import type { DashboardAnalytics } from '../types/stats';
import {
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatSignedPercent,
  formatTempo,
} from '../utils/format';

interface MetricStripProps {
  analytics: DashboardAnalytics;
}

export function MetricStrip({ analytics }: MetricStripProps) {
  const { momentum, bestDay, bestWeek } = analytics;
  const momentumPositive = momentum.changePct !== null && momentum.changePct > 0;
  const momentumNegative = momentum.changePct !== null && momentum.changePct < 0;

  return (
    <section
      aria-label="Schlüsselkennzahlen"
      className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] py-1 sm:grid-cols-4 sm:divide-x sm:divide-y-0"
    >
      {/* 1. Average / day */}
      <div className="py-4 pr-4 sm:py-5 sm:pr-5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          Ø Downloads / Tag
        </div>
        <div className="mt-1.5 tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {formatDecimal(analytics.avgPerDayPeriod)}
        </div>
        <div className="mt-1 tabular-nums text-xs text-[var(--text-tertiary)]">
          30-Tage-Schnitt: {formatDecimal(analytics.avgPerDay30d)} / Tag
        </div>
      </div>

      {/* 2. Download tempo */}
      <div className="py-4 pl-4 sm:px-5 sm:py-5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          Download-Tempo
        </div>
        <div className="mt-1.5 tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {formatTempo(analytics.paceMinutesPerDownload)}
        </div>
        <div className="mt-1 tabular-nums text-xs text-[var(--text-tertiary)]">
          {analytics.currentStreakDays > 0
            ? `${analytics.currentStreakDays} ${
                analytics.currentStreakDays === 1 ? 'Tag' : 'Tage'
              } in Folge aktiv`
            : 'Aktuell keine Tages-Serie'}
        </div>
      </div>

      {/* 3. Record day + record week */}
      <div className="py-4 pr-4 sm:px-5 sm:py-5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          Rekordtag
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            {bestDay ? formatNumber(bestDay.delta) : '–'}
          </span>
          {bestDay && (
            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              {bestDay.isLive ? 'heute (live)' : `am ${formatDateShort(bestDay.date)}`}
            </span>
          )}
        </div>
        <div className="mt-1 tabular-nums text-xs text-[var(--text-tertiary)]">
          {bestWeek
            ? `Beste Woche: ${formatNumber(bestWeek.total)} (${formatDateShort(
                bestWeek.startDate
              )} – ${formatDateShort(bestWeek.endDate)})`
            : 'Wochenrekord ab 7 Tagen'}
        </div>
      </div>

      {/* 4. 7-day momentum */}
      <div className="py-4 pl-4 sm:py-5 sm:pl-5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          7-Tage-Momentum
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span
            className={`tabular-nums text-2xl font-semibold tracking-[-0.02em] ${
              momentumPositive
                ? 'text-[var(--accent-gain)]'
                : momentumNegative
                ? 'text-[var(--accent-loss)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {momentum.available
              ? formatSignedPercent(momentum.changePct)
              : `${formatNumber(momentum.last7d)}`}
          </span>
        </div>
        <div className="mt-1 tabular-nums text-xs text-[var(--text-tertiary)]">
          {momentum.available
            ? `${formatNumber(momentum.last7d)} vs. ${formatNumber(
                momentum.prev7d
              )} in Vorwoche`
            : 'Downloads in letzten 7 Tagen'}
        </div>
      </div>
    </section>
  );
}
