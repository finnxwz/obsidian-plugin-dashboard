import type {
  ChartMode,
  DailyGranularity,
  SelectedScope,
  TimeframeKey,
} from '../types/stats';

export interface UrlDashboardState {
  scope: SelectedScope;
  timeframe: TimeframeKey;
  chartMode: ChartMode;
  granularity: DailyGranularity;
  splitByPlugin: boolean;
  showForecast: boolean;
  showVersions: boolean;
}

const VALID_TIMEFRAMES = new Set<TimeframeKey>(['7d', '30d', '90d', '1y', 'all']);
const VALID_MODES = new Set<ChartMode>(['cumulative', 'daily', 'launch']);
const VALID_GRANULARITIES = new Set<DailyGranularity>(['day', 'week', 'month']);

export function readInitialUrlState(): UrlDashboardState {
  const defaults: UrlDashboardState = {
    scope: 'all',
    timeframe: 'all',
    chartMode: 'cumulative',
    granularity: 'day',
    splitByPlugin: false,
    showForecast: false,
    showVersions: true,
  };

  try {
    const params = new URLSearchParams(window.location.search);
    const plugin = params.get('plugin');
    if (plugin && plugin.trim().length > 0) {
      defaults.scope = plugin.trim();
    }
    const range = params.get('range') as TimeframeKey | null;
    if (range && VALID_TIMEFRAMES.has(range)) {
      defaults.timeframe = range;
    }
    const mode = params.get('mode') as ChartMode | null;
    if (mode && VALID_MODES.has(mode)) {
      defaults.chartMode = mode;
    }
    const gran = params.get('gran') as DailyGranularity | null;
    if (gran && VALID_GRANULARITIES.has(gran)) {
      defaults.granularity = gran;
    }
    if (params.get('split') === '1') {
      defaults.splitByPlugin = true;
    }
    if (params.get('forecast') === '1') {
      defaults.showForecast = true;
    }
    if (params.get('versions') === '0' || params.get('releases') === '0') {
      defaults.showVersions = false;
    }
  } catch {
    // Ignore URL parsing errors
  }

  return defaults;
}

export function writeUrlState(state: UrlDashboardState): void {
  try {
    const params = new URLSearchParams();
    if (state.scope !== 'all') params.set('plugin', state.scope);
    if (state.timeframe !== 'all') params.set('range', state.timeframe);
    if (state.chartMode !== 'cumulative') params.set('mode', state.chartMode);
    if (state.chartMode === 'daily' && state.granularity !== 'day') {
      params.set('gran', state.granularity);
    }
    if (state.scope === 'all' && state.chartMode !== 'launch' && state.splitByPlugin) {
      params.set('split', '1');
    }
    if (state.chartMode === 'cumulative' && !state.splitByPlugin && state.showForecast) {
      params.set('forecast', '1');
    }
    if (!state.showVersions) params.set('versions', '0');

    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // Ignore history API errors
  }
}
