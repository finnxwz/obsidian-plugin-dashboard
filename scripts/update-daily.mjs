import fs from 'node:fs/promises';
import {
  HISTORY_PATH,
  OBSIDIAN_API_BASE,
  OBSIDIAN_RAW_BASE,
  buildRankIndex,
  computeEcosystemGap,
  discoverPlugins,
  fetchJsonWithRetry,
  githubHeaders,
  readConfig,
  writeHistoryFile,
} from './obsidian-utils.mjs';
import { runBackfill } from './backfill-history.mjs';

async function loadExistingHistory() {
  try {
    const raw = await fs.readFile(HISTORY_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function fetchLatestStatsCommitMeta() {
  try {
    const commits = await fetchJsonWithRetry(
      `${OBSIDIAN_API_BASE}/commits?path=community-plugin-stats.json&per_page=1`,
      { headers: githubHeaders() },
      2
    );
    if (Array.isArray(commits) && commits[0]) {
      const iso = commits[0]?.commit?.committer?.date || commits[0]?.commit?.author?.date;
      return {
        sha: commits[0].sha,
        date: iso ? iso.slice(0, 10) : new Date().toISOString().slice(0, 10),
      };
    }
  } catch (err) {
    console.warn('Could not read latest commit metadata, falling back to today UTC:', err.message);
  }
  return {
    sha: null,
    date: new Date().toISOString().slice(0, 10),
  };
}

async function runDailyUpdate() {
  const existing = await loadExistingHistory();
  if (!existing || !Array.isArray(existing.history) || existing.history.length === 0) {
    console.log('No existing history.json found — running full backfill instead.');
    await runBackfill();
    return;
  }

  const config = await readConfig();
  const { matchedPlugins, allPluginsById } = await discoverPlugins(config);

  if (matchedPlugins.length === 0) {
    throw new Error(`No plugins found for githubUsername="${config.githubUsername}".`);
  }

  const [latestStats, commitMeta] = await Promise.all([
    fetchJsonWithRetry(`${OBSIDIAN_RAW_BASE}/HEAD/community-plugin-stats.json`, {
      headers: { 'User-Agent': 'obsidian-plugin-dashboard-bot' },
    }),
    fetchLatestStatsCommitMeta(),
  ]);

  const rankIndex = buildRankIndex(latestStats);
  const pluginsDay = {};
  const ecosystem = {};
  let portfolioDownloads = 0;

  for (const p of matchedPlugins) {
    const dl = latestStats?.[p.id]?.downloads;
    if (typeof dl === 'number') {
      portfolioDownloads += dl;
      pluginsDay[p.id] = {
        downloads: dl,
        rank: rankIndex.ranks.get(p.id) ?? null,
      };
      ecosystem[p.id] = computeEcosystemGap(dl, rankIndex, allPluginsById);
    }
  }

  const nextHistory = [...existing.history];
  const snapshotEntry = {
    date: commitMeta.date,
    totalPlugins: rankIndex.totalPlugins,
    plugins: pluginsDay,
  };

  const existingIdx = nextHistory.findIndex((s) => s.date === commitMeta.date);
  if (existingIdx >= 0) {
    nextHistory[existingIdx] = snapshotEntry;
  } else {
    nextHistory.push(snapshotEntry);
    nextHistory.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Recompute firstSeen dates cleanly across entire history
  const firstSeenById = new Map();
  for (const snap of nextHistory) {
    for (const id of Object.keys(snap.plugins || {})) {
      if (!firstSeenById.has(id)) {
        firstSeenById.set(id, snap.date);
      }
    }
  }

  const sortedPlugins = [...matchedPlugins]
    .sort((a, b) => (latestStats?.[b.id]?.downloads ?? 0) - (latestStats?.[a.id]?.downloads ?? 0))
    .map((p) => ({
      ...p,
      firstSeen: firstSeenById.get(p.id) || commitMeta.date,
    }));

  const dataset = {
    generatedAt: new Date().toISOString(),
    sourceCommit: commitMeta.sha || existing.sourceCommit || null,
    githubUsername: config.githubUsername,
    plugins: sortedPlugins,
    ecosystem,
    portfolioRankEquivalent: computeEcosystemGap(portfolioDownloads, rankIndex, allPluginsById),
    history: nextHistory,
  };

  await writeHistoryFile(dataset);
  console.log(
    `Updated daily stats for ${commitMeta.date}: ${sortedPlugins.length} plugins, ${portfolioDownloads} total downloads.`
  );
}

runDailyUpdate().catch((err) => {
  console.error('Daily update failed:', err);
  process.exit(1);
});
