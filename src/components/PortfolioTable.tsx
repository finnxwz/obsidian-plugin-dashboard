import { ChevronRight } from 'lucide-react';
import type { PortfolioPluginSummary } from '../types/stats';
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
  timeframeLabel: string;
  onSelectPlugin: (pluginId: string) => void;
}

export function PortfolioTable({
  plugins,
  timeframeLabel,
  onSelectPlugin,
}: PortfolioTableProps) {
  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Portfolio-Vergleich
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
            Klick auf ein Plugin öffnet den individuellen Rang- und Aktivitätsverlauf
          </p>
        </div>
        <span className="hidden text-xs text-[var(--text-tertiary)] sm:inline">
          {timeframeLabel}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <table className="w-full min-w-[580px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 text-xs font-medium text-[var(--text-secondary)]">
              <th scope="col" className="py-2.5 pl-4 pr-3 font-medium">
                Plugin
              </th>
              <th scope="col" className="px-2.5 py-2.5 font-medium">
                Anteil
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-medium">
                Gesamt
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-medium">
                Zuwachs
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-medium">
                Rang
              </th>
              <th scope="col" className="py-2.5 pl-2.5 pr-4 text-right font-medium">
                30T-Verlauf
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
                <td className="py-3.5 pl-4 pr-3">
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
                      <div className="whitespace-nowrap tabular-nums text-[11.5px] text-[var(--text-tertiary)]">
                        seit {formatDateShort(item.meta.firstSeen)} · {formatDecimal(item.avgPerDay30d)}/Tag
                      </div>
                    </div>
                  </div>
                </td>

                <td className="px-2.5 py-3.5">
                  <div className="flex w-24 items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${Math.max(4, item.sharePct)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                    <span className="w-11 shrink-0 whitespace-nowrap text-right tabular-nums text-xs text-[var(--text-secondary)]">
                      {formatPercent(item.sharePct)}
                    </span>
                  </div>
                </td>

                <td className="whitespace-nowrap px-2.5 py-3.5 text-right tabular-nums text-[14px] font-semibold text-[var(--text-primary)]">
                  {formatNumber(item.currentDownloads)}
                </td>

                <td className="whitespace-nowrap px-2.5 py-3.5 text-right">
                  <div className="tabular-nums text-[13px] font-medium text-[var(--accent-gain)]">
                    {formatSignedNumber(item.periodDelta)}
                  </div>
                  <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                    {item.periodGrowthPct !== null
                      ? formatSignedPercent(item.periodGrowthPct)
                      : 'seit Start'}
                  </div>
                </td>

                <td className="whitespace-nowrap px-2.5 py-3.5 text-right">
                  <div className="tabular-nums text-[13px] font-medium text-[var(--text-primary)]">
                    {item.rank !== null ? `#${formatNumber(item.rank)}` : '–'}
                  </div>
                  <div className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                    {item.percentile !== null ? `Top ${formatPercent(item.percentile)}` : ''}
                  </div>
                </td>

                <td className="py-3.5 pl-2.5 pr-4">
                  <div className="flex justify-end">
                    <Sparkline values={item.sparkline} color={item.color} width={76} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
