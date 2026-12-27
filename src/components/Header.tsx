import { Moon, RefreshCw, Sun } from 'lucide-react';
import type { LiveStatus, PortfolioPluginSummary, SelectedScope } from '../types/stats';
import { formatDateNumeric, formatNumber, formatRelativeTime } from '../utils/format';
import { ObsidianLogo } from './ObsidianLogo';

interface HeaderProps {
  githubUsername: string;
  plugins: PortfolioPluginSummary[];
  totalDownloads: number;
  selectedScope: SelectedScope;
  onSelectScope: (scope: SelectedScope) => void;
  liveStatus: LiveStatus;
  onRefreshLive: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function Header({
  githubUsername,
  plugins,
  totalDownloads,
  selectedScope,
  onSelectScope,
  liveStatus,
  onRefreshLive,
  isDark,
  onToggleTheme,
}: HeaderProps) {
  const isGitHubLive = liveStatus.state === 'live' && liveStatus.source === 'github-live';
  const isObsidianFallback =
    liveStatus.state === 'live' && liveStatus.source === 'obsidian-daily';

  const statusDotColor = isGitHubLive
    ? 'bg-[var(--accent-gain)]'
    : liveStatus.state === 'syncing'
    ? 'bg-[var(--accent-gain)] animate-pulse'
    : isObsidianFallback
    ? 'bg-amber-500'
    : 'bg-[var(--text-tertiary)]';

  const statusText =
    liveStatus.state === 'syncing'
      ? 'Synchronisiere …'
      : isGitHubLive
      ? `Live · ${formatRelativeTime(liveStatus.syncedAt)}`
      : isObsidianFallback && liveStatus.latestDate
      ? `Obsidian-Stand · ${formatDateNumeric(liveStatus.latestDate)}`
      : liveStatus.latestDate
      ? `Snapshot · ${formatDateNumeric(liveStatus.latestDate)}`
      : 'Snapshot';

  const compactMobileStatus =
    liveStatus.state === 'syncing'
      ? 'Sync …'
      : isGitHubLive
      ? 'Live'
      : isObsidianFallback
      ? 'Obsidian'
      : 'Snapshot';

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Top brand + controls bar */}
        <div className="flex h-14 items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => onSelectScope('all')}
              className="group flex min-w-0 items-center gap-2.5 rounded-lg py-1 pr-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
            >
              <ObsidianLogo className="h-6 w-6 shrink-0 transition-transform duration-150 group-hover:scale-105" />
              <span className="truncate text-[14.5px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[16px]">
                Obsidian Plugins <span className="font-normal">Admin Dashboard</span>
              </span>
            </button>
            <span className="hidden text-xs font-medium text-[var(--text-tertiary)] md:inline">
              @{githubUsername}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Live status — visible on both mobile (compact) and desktop */}
            <div
              className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] sm:gap-2 sm:px-2.5"
              title={liveStatus.message || statusText}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotColor}`} />
              <span className="tabular-nums sm:hidden">{compactMobileStatus}</span>
              <span className="hidden tabular-nums sm:inline">{statusText}</span>
            </div>

            <button
              type="button"
              onClick={onRefreshLive}
              disabled={liveStatus.state === 'syncing'}
              aria-label="Live-Daten von GitHub und Obsidian neu laden"
              title="Live-Daten aktualisieren"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${liveStatus.state === 'syncing' ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Zu hellem Design wechseln' : 'Zu dunklem Design wechseln'}
              title={isDark ? 'Light Mode aktivieren' : 'Dark Mode aktivieren'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Clean GitHub-style plugin scope filter rail */}
        <nav
          aria-label="Plugin-Filter"
          className="no-scrollbar -mb-px flex items-center gap-1 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => onSelectScope('all')}
            aria-pressed={selectedScope === 'all'}
            className={`relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--text-primary)] ${
              selectedScope === 'all'
                ? 'font-semibold text-[var(--text-primary)]'
                : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>Alle Plugins</span>
            <span className="tabular-nums text-[12px] font-normal text-[var(--text-tertiary)]">
              {formatNumber(totalDownloads)}
            </span>
            {selectedScope === 'all' && (
              <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
            )}
          </button>

          {plugins.map((plugin) => {
            const isActive = selectedScope === plugin.meta.id;
            return (
              <button
                key={plugin.meta.id}
                type="button"
                onClick={() => onSelectScope(plugin.meta.id)}
                aria-pressed={isActive}
                className={`relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--text-primary)] ${
                  isActive
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: plugin.color }}
                  aria-hidden="true"
                />
                <span>{plugin.meta.name}</span>
                <span className="tabular-nums text-[12px] font-normal text-[var(--text-tertiary)]">
                  {formatNumber(plugin.currentDownloads)}
                </span>
                {isActive && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
