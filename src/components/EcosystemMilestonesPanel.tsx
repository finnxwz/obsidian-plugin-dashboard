import { Check, ChevronRight, Download } from 'lucide-react';
import type { DashboardAnalytics } from '../types/stats';
import {
  formatDateFull,
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatPercent,
  formatSignedNumber,
} from '../utils/format';

interface EcosystemMilestonesPanelProps {
  analytics: DashboardAnalytics;
  layout?: 'horizontal' | 'stacked';
  onSelectPlugin: (pluginId: string) => void;
}

export function EcosystemMilestonesPanel({
  analytics,
  layout = 'stacked',
  onSelectPlugin,
}: EcosystemMilestonesPanelProps) {
  const { ecosystem, milestones, activePlugin, portfolioHighlights } = analytics;

  const rankJumpCount =
    ecosystem && ecosystem.nextRank !== null
      ? Math.max(1, ecosystem.rank - ecosystem.nextRank)
      : null;

  const markerLeftPct = ecosystem
    ? Math.min(98, Math.max(2, ecosystem.percentile))
    : 50;

  const highlightRows = [
    portfolioHighlights.topMover7d && {
      key: 'mover7d',
      label: 'Stärkstes Wachstum (7T)',
      pluginId: portfolioHighlights.topMover7d.pluginId,
      pluginName: portfolioHighlights.topMover7d.name,
      color: portfolioHighlights.topMover7d.color,
      value: formatSignedNumber(portfolioHighlights.topMover7d.delta7d),
      valueAccent: portfolioHighlights.topMover7d.delta7d > 0,
      showDownloadIcon: true,
      sub: `${formatPercent(portfolioHighlights.topMover7d.shareOfWeekPct)} der Woche`,
    },
    portfolioHighlights.fastestPace && {
      key: 'pace',
      label: 'Höchstes Tempo',
      pluginId: portfolioHighlights.fastestPace.pluginId,
      pluginName: portfolioHighlights.fastestPace.name,
      color: portfolioHighlights.fastestPace.color,
      value: `${formatDecimal(portfolioHighlights.fastestPace.avgPerDay30d)} / Tag`,
      valueAccent: false,
      showDownloadIcon: true,
      sub: `seit ${formatDateShort(portfolioHighlights.fastestPace.firstSeen)}`,
    },
    portfolioHighlights.bestRanked && {
      key: 'rank',
      label: 'Bester Ökosystem-Rang',
      pluginId: portfolioHighlights.bestRanked.pluginId,
      pluginName: portfolioHighlights.bestRanked.name,
      color: portfolioHighlights.bestRanked.color,
      value: `#${formatNumber(portfolioHighlights.bestRanked.rank)}`,
      valueAccent: false,
      showDownloadIcon: false,
      sub:
        portfolioHighlights.bestRanked.percentile !== null
          ? `Top ${formatPercent(portfolioHighlights.bestRanked.percentile)}`
          : 'im Verzeichnis',
    },
    portfolioHighlights.biggestRankClimb && {
      key: 'climb',
      label: 'Größter Rang-Aufstieg',
      pluginId: portfolioHighlights.biggestRankClimb.pluginId,
      pluginName: portfolioHighlights.biggestRankClimb.name,
      color: portfolioHighlights.biggestRankClimb.color,
      value: `+${formatNumber(portfolioHighlights.biggestRankClimb.rankGain)} Plätze`,
      valueAccent: true,
      showDownloadIcon: false,
      sub: `seit ${formatDateShort(portfolioHighlights.biggestRankClimb.firstSeen)}`,
    },
  ].filter((row): row is NonNullable<typeof row> => Boolean(row));

  const milestoneBody = (
    <div className="flex flex-1 flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
      <div>
        {layout === 'stacked' && (
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Nächster Meilenstein
            </h2>
            <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
              {formatPercent(milestones.progressPct)}
            </span>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Download
              className="h-5 w-5 shrink-0 text-[var(--text-tertiary)]"
              aria-hidden="true"
            />
            <div className="flex items-baseline gap-1.5">
              <span className="tabular-nums text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                {formatNumber(milestones.nextMilestone)}
              </span>
              <span className="text-sm font-medium text-[var(--text-secondary)]">
                Downloads
              </span>
            </div>
          </div>
          <span className="tabular-nums text-xs text-[var(--text-secondary)]">
            noch {formatNumber(milestones.remaining)} offen
          </span>
        </div>

        <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent-gain)] transition-[width] duration-300"
            style={{ width: `${Math.max(2, milestones.progressPct)}%` }}
          />
        </div>

        <div className="mt-3 text-xs text-[var(--text-secondary)]">
          {milestones.estimatedDate ? (
            <span className="tabular-nums">
              Prognose:{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                ca. {formatDateFull(milestones.estimatedDate)}
              </strong>{' '}
              (in ~{formatNumber(milestones.estimatedDaysLeft ?? 0)} Tagen bei Ø{' '}
              {formatDecimal(
                analytics.avgPerDay30d > 0 ? analytics.avgPerDay30d : analytics.avgPerDayPeriod
              )}{' '}
              / Tag)
            </span>
          ) : (
            <span>Prognose ab regelmäßigem Tageszuwachs verfügbar.</span>
          )}
        </div>
      </div>

      {milestones.achieved.length > 0 && (
        <div className="mt-5 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="text-[11.5px] font-medium text-[var(--text-tertiary)]">
            Erreichte Meilensteine
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {milestones.achieved.slice(-5).map((item) => (
              <div
                key={item.value}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs"
              >
                <Check className="h-3 w-3 text-[var(--accent-gain)]" aria-hidden="true" />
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
  );

  if (layout === 'horizontal' && !activePlugin) {
    return (
      <section
        aria-label="Highlights und Meilensteine"
        className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] py-8 lg:grid-cols-12 lg:items-stretch"
      >
        <div className="flex flex-col lg:col-span-7">
          <div className="flex items-baseline justify-between gap-2 pb-3">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Portfolio-Highlights
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                Spitzenwerte deiner Plugins im Überblick
              </p>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 sm:px-5">
            <div className="divide-y divide-[var(--border-subtle)]">
              {highlightRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onSelectPlugin(row.pluginId)}
                  className="group -mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors duration-150 hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] text-[var(--text-tertiary)]">{row.label}</div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                        {row.pluginName}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`inline-flex items-center justify-end gap-1.5 tabular-nums text-[14px] font-semibold ${
                        row.valueAccent
                          ? 'text-[var(--accent-gain)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {row.showDownloadIcon && (
                        <Download
                          className="h-3.5 w-3.5 text-[var(--text-tertiary)]"
                          aria-hidden="true"
                        />
                      )}
                      <span>{row.value}</span>
                    </div>
                    <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                      {row.sub}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2 pb-3">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Nächster Meilenstein
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
                Fortschritt und Prognose für alle Plugins
              </p>
            </div>
            <span className="shrink-0 tabular-nums text-xs font-semibold text-[var(--text-secondary)]">
              {formatPercent(milestones.progressPct)}
            </span>
          </div>

          {milestoneBody}
        </div>
      </section>
    );
  }

  return (
    <div className="flex h-full flex-col gap-5">
      {activePlugin ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Ökosystem-Rang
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

              <div className="mt-4">
                <div className="relative h-1.5 w-full rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[var(--text-primary)]/18"
                    style={{ width: `${markerLeftPct}%` }}
                  />
                  <div
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-card)] bg-[var(--accent-gain)]"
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

              <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {ecosystem.downloadsToNextRank !== null && ecosystem.nextRank !== null && (
                  <div>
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
                    {ecosystem.nextRankPluginName && (
                      <span className="text-[var(--text-tertiary)]">
                        {' '}
                        · vor dir: „{ecosystem.nextRankPluginName}“
                      </span>
                    )}
                    .
                  </div>
                )}

                {ecosystem.nextTierTarget && (
                  <div className="flex items-baseline justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2 text-[11.5px]">
                    <span className="text-[var(--text-secondary)]">
                      Nächste Etappe:{' '}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        {ecosystem.nextTierTarget.label}
                      </strong>{' '}
                      <span className="tabular-nums text-[var(--text-tertiary)]">
                        (#{formatNumber(ecosystem.nextTierTarget.targetRank)})
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums font-medium text-[var(--text-primary)]">
                      noch {formatNumber(ecosystem.nextTierTarget.downloadsRemaining)}
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-[var(--text-tertiary)]">
              Keine Ökosystem-Daten verfügbar.
            </p>
          )}
        </div>
      ) : null}

      {milestoneBody}
    </div>
  );
}
