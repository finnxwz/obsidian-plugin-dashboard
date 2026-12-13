import { Check } from 'lucide-react';
import type { DashboardAnalytics } from '../types/stats';
import {
  formatDateFull,
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatPercent,
} from '../utils/format';

interface EcosystemMilestonesPanelProps {
  analytics: DashboardAnalytics;
}

export function EcosystemMilestonesPanel({ analytics }: EcosystemMilestonesPanelProps) {
  const { ecosystem, milestones, activePlugin } = analytics;

  const rankJumpCount =
    ecosystem && ecosystem.nextRank !== null
      ? Math.max(1, ecosystem.rank - ecosystem.nextRank)
      : null;

  // Position on percentile track: 0% (left = rank #1) to 100% (right = last rank)
  const markerLeftPct = ecosystem
    ? Math.min(98, Math.max(2, ecosystem.percentile))
    : 50;

  return (
    <div className="flex flex-col gap-5">
      {/* Ecosystem position block */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            {activePlugin ? 'Ökosystem-Rang' : 'Portfolio im Ökosystem'}
          </h2>
          {ecosystem && (
            <span className="tabular-nums text-xs font-semibold text-[var(--accent-gain)]">
              Top {formatPercent(ecosystem.percentile)}
            </span>
          )}
        </div>

        {ecosystem ? (
          <>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="tabular-nums text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                #{formatNumber(ecosystem.rank)}
              </span>
              <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                von {formatNumber(ecosystem.totalPlugins)} Obsidian-Plugins
              </span>
            </div>

            {!activePlugin && (
              <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                Fiktiver Einzel-Rang für alle deine Plugins zusammen ({formatNumber(analytics.currentDownloads)} Downloads)
              </p>
            )}

            {/* Clean percentile track */}
            <div className="mt-4">
              <div className="relative h-1.5 w-full rounded-full bg-[var(--border-subtle)]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[var(--text-primary)]/18"
                  style={{ width: `${markerLeftPct}%` }}
                />
                <div
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent-gain)]"
                  style={{ left: `${markerLeftPct}%` }}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-[var(--text-tertiary)]">
                <span>#1 (Spitze)</span>
                <span>Top 50 %</span>
                <span>#{formatNumber(ecosystem.totalPlugins)}</span>
              </div>
            </div>

            {/* Next rank jump insight */}
            {ecosystem.downloadsToNextRank !== null && ecosystem.nextRank !== null && (
              <div className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                Noch{' '}
                <strong className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {formatNumber(ecosystem.downloadsToNextRank)}{' '}
                  {ecosystem.downloadsToNextRank === 1 ? 'Download' : 'Downloads'}
                </strong>{' '}
                bis Platz{' '}
                <strong className="tabular-nums font-semibold text-[var(--text-primary)]">
                  #{formatNumber(ecosystem.nextRank)}
                </strong>
                {rankJumpCount !== null && rankJumpCount > 1 && (
                  <span className="tabular-nums text-[var(--accent-gain)]">
                    {' '}
                    (+{formatNumber(rankJumpCount)} Plätze)
                  </span>
                )}
                .
              </div>
            )}
          </>
        ) : (
          <p className="mt-2 text-xs text-[var(--text-tertiary)]">
            Keine Ökosystem-Daten verfügbar.
          </p>
        )}
      </div>

      {/* Milestones & forecast block */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Nächster Meilenstein
          </h2>
          <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
            {formatPercent(milestones.progressPct)}
          </span>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            {formatNumber(milestones.nextMilestone)}
          </span>
          <span className="tabular-nums text-xs text-[var(--text-secondary)]">
            noch {formatNumber(milestones.remaining)} offen
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent-gain)] transition-[width] duration-300"
            style={{ width: `${Math.max(2, milestones.progressPct)}%` }}
          />
        </div>

        <div className="mt-2.5 text-xs text-[var(--text-secondary)]">
          {milestones.estimatedDate ? (
            <span className="tabular-nums">
              Prognose:{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                ca. {formatDateFull(milestones.estimatedDate)}
              </strong>{' '}
              (in ~{formatNumber(milestones.estimatedDaysLeft ?? 0)} Tagen bei Ø{' '}
              {formatDecimal(analytics.avgPerDay30d > 0 ? analytics.avgPerDay30d : analytics.avgPerDayPeriod)} / Tag)
            </span>
          ) : (
            <span>Prognose ab regelmäßigem Tageszuwachs verfügbar.</span>
          )}
        </div>

        {/* Achieved milestones timeline */}
        {milestones.achieved.length > 0 && (
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="text-[11.5px] font-medium text-[var(--text-tertiary)]">
              Erreichte Meilensteine
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {milestones.achieved.slice(-5).map((item) => (
                <div
                  key={item.value}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-1 text-xs"
                >
                  <Check className="h-3 w-3 text-[var(--accent-gain)]" />
                  <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {formatNumber(item.value)}
                  </span>
                  <span className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                    {formatDateShort(item.date)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
