import { ChevronRight } from 'lucide-react';
import type { PortfolioPluginSummary, TimeframeKey } from '../types/stats';
import {
  formatDateShort,
  formatDecimal,
  formatNumber,
  formatPercent,
  formatSignedNumber,
  formatSignedPercent,
} from '../utils/format';
import { Sparkline } from './Sparkline';

interface PortfolioTableProps {
  plugins: PortfolioPluginSummary[];
  totalDownloads: number;
  totalPeriodDelta: number;
  totalPeriodGrowthPct: number | null;
  totalLast24hDelta: number;
  totalLast24hGrowthPct: number | null;
  portfolioSparkline: number[];
  hasLiveIntraday?: boolean;
  timeframe: TimeframeKey;
  timeframeLabel: string;
  onSelectPlugin: (pluginId: string) => void;
}

export function PortfolioTable({
  plugins,
  totalDownloads,
  totalPeriodDelta,
  totalPeriodGrowthPct,
  totalLast24hDelta,
  totalLast24hGrowthPct,
  portfolioSparkline,
  hasLiveIntraday = false,
  timeframe,
  timeframeLabel,
  onSelectPlugin,
}: PortfolioTableProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Portfolio-Vergleich
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
            Klick auf ein Plugin öffnet den individuellen Rang- und Aktivitätsverlauf
          </p>
        </div>
        <span className="hidden shrink-0 text-xs text-[var(--text-tertiary)] sm:inline">
          {timeframeLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <table className="h-full w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 text-xs font-medium text-[var(--text-secondary)]">
              <th scope="col" className="py-2.5 pl-4 pr-2 font-medium">
                Plugin
              </th>
              <th scope="col" className="hidden px-2 py-2.5 font-medium sm:table-cell">
                Anteil
              </th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium">
                Gesamt
              </th>
              <th scope="col" className="whitespace-nowrap px-2 py-2.5 text-right font-medium">
                {timeframe === 'all' ? (hasLiveIntraday ? 'Heute' : '24 Stunden') : 'Zuwachs'}
              </th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium">
                Rang
              </th>
              <th
                scope="col"
                className="hidden whitespace-nowrap py-2.5 pl-2 pr-4 text-right font-medium md:table-cell"
              >
                30T-Trend
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {plugins.map((item) => (
              <tr
                key={item.meta.id}
                tabIndex={0}
                role="button"
                aria-label={`${item.meta.name} auswählen`}
                onClick={() => onSelectPlugin(item.meta.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlugin(item.meta.id);
                  }
                }}
                className="group cursor-pointer transition-colors duration-150 hover:bg-[var(--bg-subtle)]/75 focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none"
              >
                <td className="py-4 pl-4 pr-2 align-middle">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[14px] font-semibold text-[var(--text-primary)]">
                        <span className="truncate">{item.meta.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                      </div>
                      <div className="whitespace-nowrap tabular-nums text-[11px] text-[var(--text-tertiary)]">
                        seit {formatDateShort(item.meta.firstSeen)} · {formatDecimal(item.avgPerDay30d)}/Tag
                      </div>
                    </div>
                  </div>
                </td>

                <td className="hidden px-2 py-4 align-middle sm:table-cell">
                  <div className="w-16">
                    <div className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                      {formatPercent(item.sharePct)}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${Math.max(5, item.sharePct)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                </td>

                <td className="whitespace-nowrap px-2 py-4 text-right align-middle tabular-nums text-[14px] font-semibold text-[var(--text-primary)]">
                  {formatNumber(item.currentDownloads)}
                </td>

                <td className="whitespace-nowrap px-2 py-4 text-right align-middle">
                  {timeframe === 'all' ? (
                    <>
                      <div
                        className={`tabular-nums text-[13px] font-medium ${
                          item.last24hDelta > 0
                            ? 'text-[var(--accent-gain)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatSignedNumber(item.last24hDelta)}
                      </div>
                      <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                        {item.last24hGrowthPct !== null
                          ? formatSignedPercent(item.last24hGrowthPct)
                          : '0,0\u00A0%'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tabular-nums text-[13px] font-medium text-[var(--accent-gain)]">
                        {formatSignedNumber(item.periodDelta)}
                      </div>
                      <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                        {item.periodGrowthPct !== null
                          ? formatSignedPercent(item.periodGrowthPct)
                          : 'im Zeitraum'}
                      </div>
                    </>
                  )}
                </td>

                <td className="whitespace-nowrap px-2 py-4 text-right align-middle">
                  <div className="tabular-nums text-[13px] font-medium text-[var(--text-primary)]">
                    {item.rank !== null ? `#${formatNumber(item.rank)}` : '–'}
                  </div>
                  <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                    {item.percentile !== null ? `Top ${formatPercent(item.percentile)}` : ''}
                  </div>
                </td>

                <td className="hidden py-4 pl-2 pr-4 align-middle md:table-cell">
                  <div className="flex justify-end">
                    <Sparkline values={item.sparkline} color={item.color} width={60} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 text-xs">
              <td className="whitespace-nowrap py-3.5 pl-4 pr-2 font-semibold text-[var(--text-primary)]">
                Gesamt ({plugins.length})
              </td>
              <td className="hidden px-2 py-3.5 sm:table-cell">
                <div className="w-16">
                  <div className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                    100,0&nbsp;%
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                    <div className="h-full w-full rounded-full bg-[var(--text-primary)]/35" />
                  </div>
                </div>
              </td>
              <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums text-[14px] font-semibold text-[var(--text-primary)]">
                {formatNumber(totalDownloads)}
              </td>
              <td className="whitespace-nowrap px-2 py-3.5 text-right">
                {timeframe === 'all' ? (
                  <>
                    <div
                      className={`tabular-nums text-[13px] font-semibold ${
                        totalLast24hDelta > 0
                          ? 'text-[var(--accent-gain)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatSignedNumber(totalLast24hDelta)}
                    </div>
                    <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                      {totalLast24hGrowthPct !== null
                        ? formatSignedPercent(totalLast24hGrowthPct)
                        : '0,0\u00A0%'}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="tabular-nums text-[13px] font-semibold text-[var(--accent-gain)]">
                      {formatSignedNumber(totalPeriodDelta)}
                    </div>
                    <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                      {totalPeriodGrowthPct !== null
                        ? formatSignedPercent(totalPeriodGrowthPct)
                        : 'im Zeitraum'}
                    </div>
                  </>
                )}
              </td>
              <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums text-[11px] text-[var(--text-tertiary)]">
                –
              </td>
              <td className="hidden py-3.5 pl-2 pr-4 md:table-cell">
                <div className="flex justify-end">
                  <Sparkline
                    values={portfolioSparkline}
                    color="var(--accent-gain)"
                    width={60}
                  />
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
