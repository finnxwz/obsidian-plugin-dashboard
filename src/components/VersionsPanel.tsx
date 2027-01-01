import { ArrowUpRight, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PluginRelease } from '../types/stats';
import { formatDateShort, formatNumber, formatPercent } from '../utils/format';

interface VersionsPanelProps {
  pluginName: string;
  versions: PluginRelease[];
  isLoading: boolean;
}

type AssetMetricMode = 'manifest' | 'mainJs';

export function VersionsPanel({ pluginName, versions, isLoading }: VersionsPanelProps) {
  const [metricMode, setMetricMode] = useState<AssetMetricMode>('manifest');

  const hasMainJsData = useMemo(
    () => versions.some((v) => typeof v.mainJsDownloads === 'number'),
    [versions]
  );

  const effectiveMode: AssetMetricMode =
    metricMode === 'mainJs' && hasMainJsData ? 'mainJs' : 'manifest';

  const stats = useMemo(() => {
    const manifestTotal = versions.reduce((sum, v) => sum + v.manifestDownloads, 0);
    const mainJsTotal = versions.reduce((sum, v) => sum + (v.mainJsDownloads ?? 0), 0);
    const activeTotal = effectiveMode === 'mainJs' ? mainJsTotal : manifestTotal;
    const latest = versions[0] ?? null;
    const latestCount = latest
      ? effectiveMode === 'mainJs'
        ? (latest.mainJsDownloads ?? 0)
        : latest.manifestDownloads
      : 0;
    const latestSharePct = activeTotal > 0 ? (latestCount / activeTotal) * 100 : 0;

    return {
      manifestTotal,
      mainJsTotal,
      activeTotal,
      latest,
      latestSharePct,
    };
  }, [versions, effectiveMode]);

  return (
    <section
      aria-label={`Versionen von ${pluginName}`}
      className="border-t border-[var(--border-subtle)] py-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Versionen
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">
            {versions.length > 0 && stats.latest ? (
              <span className="tabular-nums">
                {versions.length} {versions.length === 1 ? 'Version' : 'Versionen'} ·{' '}
                <strong className="font-medium text-[var(--text-secondary)]">
                  {formatPercent(stats.latestSharePct)}
                </strong>{' '}
                auf neuester Version ({stats.latest.tag})
              </span>
            ) : (
              'Downloads je veröffentlichter Plugin-Version'
            )}
          </p>
        </div>

        {/* Toggle between Obsidian official count (manifest.json) and actual code download (main.js) */}
        {hasMainJsData && (
          <div
            role="tablist"
            aria-label="Download-Zählart nach Datei"
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectiveMode === 'manifest'}
              onClick={() => setMetricMode('manifest')}
              className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                effectiveMode === 'manifest'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Offiziell (manifest.json)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveMode === 'mainJs'}
              onClick={() => setMetricMode('mainJs')}
              className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                effectiveMode === 'mainJs'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Code (main.js)
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
        {versions.length === 0 ? (
          <p className="py-4 text-xs text-[var(--text-tertiary)]">
            {isLoading
              ? 'Lade Versionsdaten von GitHub …'
              : 'Keine Versionsdaten verfügbar (z. B. GitHub-API-Limit erreicht).'}
          </p>
        ) : (
          <>
            <div className="space-y-3">
              {versions.slice(0, 8).map((ver) => {
                const count =
                  effectiveMode === 'mainJs' ? (ver.mainJsDownloads ?? 0) : ver.manifestDownloads;
                const sharePct = stats.activeTotal > 0 ? (count / stats.activeTotal) * 100 : 0;

                return (
                  <div key={ver.tag} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        {ver.url ? (
                          <a
                            href={ver.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold tabular-nums text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gain)]"
                          >
                            <span>{ver.tag.startsWith('v') ? ver.tag : `v${ver.tag}`}</span>
                            <ArrowUpRight className="h-3 w-3 text-[var(--text-tertiary)]" />
                          </a>
                        ) : (
                          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                            {ver.tag.startsWith('v') ? ver.tag : `v${ver.tag}`}
                          </span>
                        )}
                        {ver.isLatest && (
                          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            Aktuell
                          </span>
                        )}
                        {ver.publishedDate && (
                          <span className="tabular-nums text-[11px] text-[var(--text-tertiary)]">
                            {formatDateShort(ver.publishedDate)}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-2.5 tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          <Download className="h-3 w-3 text-[var(--text-tertiary)]" aria-hidden="true" />
                          <span>{formatNumber(count)}</span>
                        </span>
                        <span className="w-11 text-right text-[11px] text-[var(--text-tertiary)]">
                          {formatPercent(sharePct)}
                        </span>
                      </div>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${Math.max(count > 0 ? 3 : 0, sharePct)}%`,
                          backgroundColor: ver.isLatest
                            ? 'var(--accent-gain)'
                            : 'var(--text-primary)',
                          opacity: ver.isLatest ? 1 : 0.25,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11.5px] text-[var(--text-tertiary)]">
              {hasMainJsData ? (
                <>
                  <span className="tabular-nums">
                    Summe:{' '}
                    <strong className="font-medium text-[var(--text-secondary)]">
                      {formatNumber(stats.manifestTotal)}
                    </strong>{' '}
                    manifest.json ·{' '}
                    <strong className="font-medium text-[var(--text-secondary)]">
                      {formatNumber(stats.mainJsTotal)}
                    </strong>{' '}
                    main.js
                  </span>
                  <span>
                    {effectiveMode === 'manifest'
                      ? 'Obsidian zählt offiziell manifest.json (inkl. Update-Checks)'
                      : 'Reine Code-Downloads ohne reine Metadaten-Abfragen'}
                  </span>
                </>
              ) : (
                <span>Quelle: Obsidian-Versionsstatistik (Fallback ohne main.js-Aufschlüsselung)</span>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
