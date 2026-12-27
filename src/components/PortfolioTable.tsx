import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  PortfolioPluginSummary,
  PortfolioSortKey,
  SortDirection,
  TimeframeKey,
} from '../types/stats';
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
  const [sortKey, setSortKey] = useState<PortfolioSortKey>('downloads');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (key: PortfolioSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'rank' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortedPlugins = useMemo(() => {
    const list = [...plugins];
    const mul = sortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return mul * a.meta.name.localeCompare(b.meta.name, 'de');
        case 'share':
          return mul * (a.sharePct - b.sharePct);
        case 'downloads':
          return mul * (a.currentDownloads - b.currentDownloads);
        case 'delta': {
          const valA = timeframe === 'all' ? a.last24hDelta : a.periodDelta;
          const valB = timeframe === 'all' ? b.last24hDelta : b.periodDelta;
          return mul * (valA - valB);
        }
        case 'rank': {
          const rA = a.rank ?? Number.MAX_SAFE_INTEGER;
          const rB = b.rank ?? Number.MAX_SAFE_INTEGER;
          return mul * (rA - rB);
        }
        default:
          return 0;
      }
    });
    return list;
  }, [plugins, sortKey, sortDir, timeframe]);

  const renderSortIcon = (key: PortfolioSortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 shrink-0 text-[var(--text-primary)]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 shrink-0 text-[var(--text-primary)]" aria-hidden="true" />
    );
  };

  const ariaSortFor = (key: PortfolioSortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Portfolio-Vergleich
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
            Klick auf ein Plugin öffnet Rang, Versionen und Aktivitätsverlauf · Spalten sortierbar
          </p>
        </div>
        <span className="hidden shrink-0 text-xs text-[var(--text-tertiary)] sm:inline">
          {timeframeLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <table className="h-full w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 text-xs font-medium text-[var(--text-secondary)]">
              <th scope="col" aria-sort={ariaSortFor('name')} className="py-2.5 pl-3 pr-1.5 font-medium sm:pl-4 sm:pr-2">
                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  <span>Plugin</span>
                  {renderSortIcon('name')}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={ariaSortFor('share')}
                className="hidden px-2 py-2.5 font-medium sm:table-cell"
              >
                <button
                  type="button"
                  onClick={() => handleSort('share')}
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  <span>Anteil</span>
                  {renderSortIcon('share')}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={ariaSortFor('downloads')}
                className="px-1.5 py-2.5 text-right font-medium sm:px-2"
              >
                <button
                  type="button"
                  onClick={() => handleSort('downloads')}
                  className="inline-flex items-center justify-end gap-1 transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  {renderSortIcon('downloads')}
                  <span>Gesamt</span>
                </button>
              </th>
              <th
                scope="col"
                aria-sort={ariaSortFor('delta')}
                className="whitespace-nowrap px-1.5 py-2.5 text-right font-medium sm:px-2"
              >
                <button
                  type="button"
                  onClick={() => handleSort('delta')}
                  className="inline-flex items-center justify-end gap-1 transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  {renderSortIcon('delta')}
                  <span>
                    {timeframe === 'all' ? (hasLiveIntraday ? 'Heute' : '24 Stunden') : 'Zuwachs'}
                  </span>
                </button>
              </th>
              <th
                scope="col"
                aria-sort={ariaSortFor('rank')}
                className="py-2.5 pl-1.5 pr-3 text-right font-medium sm:px-2"
              >
                <button
                  type="button"
                  onClick={() => handleSort('rank')}
                  className="inline-flex items-center justify-end gap-1 transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  {renderSortIcon('rank')}
                  <span>Rang</span>
                </button>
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
            {sortedPlugins.map((item) => (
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
                <td className="py-3.5 pl-3 pr-1.5 align-middle sm:pl-4 sm:pr-2">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)] sm:text-[14px]">
                        <span className="truncate">{item.meta.name}</span>
                        {item.latestReleaseTag && (
                          <span className="hidden shrink-0 tabular-nums text-[11px] font-normal text-[var(--text-tertiary)] sm:inline">
                            {item.latestReleaseTag.startsWith('v')
                              ? item.latestReleaseTag
                              : `v${item.latestReleaseTag}`}
                          </span>
                        )}
                        <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 sm:inline" />
                      </div>
                      <div className="whitespace-nowrap tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                        seit {formatDateShort(item.meta.firstSeen)} · {formatDecimal(item.avgPerDay30d)}/Tag
                      </div>
                    </div>
                  </div>
                </td>

                <td className="hidden px-2 py-3.5 align-middle sm:table-cell">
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

                <td className="whitespace-nowrap px-1.5 py-3.5 text-right align-middle tabular-nums text-[13px] font-semibold text-[var(--text-primary)] sm:px-2 sm:text-[14px]">
                  {formatNumber(item.currentDownloads)}
                </td>

                <td className="whitespace-nowrap px-1.5 py-3.5 text-right align-middle sm:px-2">
                  {timeframe === 'all' ? (
                    <>
                      <div
                        className={`tabular-nums text-[12.5px] font-medium sm:text-[13px] ${
                          item.last24hDelta > 0
                            ? 'text-[var(--accent-gain)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatSignedNumber(item.last24hDelta)}
                      </div>
                      <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                        {item.last24hGrowthPct !== null
                          ? formatSignedPercent(item.last24hGrowthPct)
                          : '0,0\u00A0%'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tabular-nums text-[12.5px] font-medium text-[var(--accent-gain)] sm:text-[13px]">
                        {formatSignedNumber(item.periodDelta)}
                      </div>
                      <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                        {item.periodGrowthPct !== null
                          ? formatSignedPercent(item.periodGrowthPct)
                          : 'im Zeitraum'}
                      </div>
                    </>
                  )}
                </td>

                <td className="whitespace-nowrap py-3.5 pl-1.5 pr-3 text-right align-middle sm:px-2">
                  <div className="tabular-nums text-[12.5px] font-medium text-[var(--text-primary)] sm:text-[13px]">
                    {item.rank !== null ? `#${formatNumber(item.rank)}` : '–'}
                  </div>
                  <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                    {item.percentile !== null ? `Top ${formatPercent(item.percentile)}` : ''}
                  </div>
                </td>

                <td className="hidden py-3.5 pl-2 pr-4 align-middle md:table-cell">
                  <div className="flex justify-end">
                    <Sparkline values={item.sparkline} color={item.color} width={60} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 text-xs">
              <td className="whitespace-nowrap py-3.5 pl-3 pr-1.5 font-semibold text-[var(--text-primary)] sm:pl-4 sm:pr-2">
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
              <td className="whitespace-nowrap px-1.5 py-3.5 text-right tabular-nums text-[13px] font-semibold text-[var(--text-primary)] sm:px-2 sm:text-[14px]">
                {formatNumber(totalDownloads)}
              </td>
              <td className="whitespace-nowrap px-1.5 py-3.5 text-right sm:px-2">
                {timeframe === 'all' ? (
                  <>
                    <div
                      className={`tabular-nums text-[12.5px] font-semibold sm:text-[13px] ${
                        totalLast24hDelta > 0
                          ? 'text-[var(--accent-gain)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatSignedNumber(totalLast24hDelta)}
                    </div>
                    <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                      {totalLast24hGrowthPct !== null
                        ? formatSignedPercent(totalLast24hGrowthPct)
                        : '0,0\u00A0%'}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="tabular-nums text-[12.5px] font-semibold text-[var(--accent-gain)] sm:text-[13px]">
                      {formatSignedNumber(totalPeriodDelta)}
                    </div>
                    <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)] sm:text-[11px]">
                      {totalPeriodGrowthPct !== null
                        ? formatSignedPercent(totalPeriodGrowthPct)
                        : 'im Zeitraum'}
                    </div>
                  </>
                )}
              </td>
              <td className="whitespace-nowrap py-3.5 pl-1.5 pr-3 text-right tabular-nums text-[11px] text-[var(--text-tertiary)] sm:px-2">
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
