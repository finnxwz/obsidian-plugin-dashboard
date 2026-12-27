import type { VisitDeltaInfo } from '../types/stats';

const LAST_VISIT_KEY = 'obsidian-dashboard-last-visit';

interface StoredVisitSnapshot {
  totalDownloads: number;
  visitedAt: string;
}

export function readStoredVisit(): StoredVisitSnapshot | null {
  try {
    const raw = localStorage.getItem(LAST_VISIT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredVisitSnapshot;
    if (
      typeof parsed?.totalDownloads === 'number' &&
      typeof parsed?.visitedAt === 'string' &&
      Number.isFinite(parsed.totalDownloads)
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage failures
  }
  return null;
}

export function writeStoredVisit(totalDownloads: number): void {
  try {
    const payload: StoredVisitSnapshot = {
      totalDownloads,
      visitedAt: new Date().toISOString(),
    };
    localStorage.setItem(LAST_VISIT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage failures
  }
}

export function computeVisitDelta(
  previous: StoredVisitSnapshot | null,
  currentTotal: number
): VisitDeltaInfo | null {
  if (!previous) return null;
  const delta = currentTotal - previous.totalDownloads;
  if (delta <= 0) return null;
  return {
    deltaDownloads: delta,
    previousTotal: previous.totalDownloads,
    previousVisitedAt: previous.visitedAt,
  };
}
