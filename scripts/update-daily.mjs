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
  runWithConcurrency,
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

async function fetchStatsCommitsSince(sinceDate) {
  try {
    const commits = [];
    let page = 1;
    const maxPages = 5;

    while (page <= maxPages) {
      const url = `${OBSIDIAN_API_BASE}/commits?path=community-plugin-stats.json&per_page=100&since=${encodeURIComponent(
        `${sinceDate}T00:00:00Z`
      )}&page=${page}`;
      const batch = await fetchJsonWithRetry(url, { headers: githubHeaders() }, 2);
      if (!Array.isArray(batch) || batch.length === 0) break;
      commits.push(...batch);
      if (batch.length < 100) break;
      page++;
    }

    // Deduplicate to latest commit per UTC date (commits come newest-first)
    const byDate = new Map();
    for (const commit of commits) {
      const iso = commit?.commit?.committer?.date || commit?.commit?.author?.date;
      if (!iso) continue;
      const dayKey = iso.slice(0, 10);
      if (!byDate.has(dayKey)) {
        byDate.set(dayKey, {
          date: dayKey,
          sha: commit.sha,
        });
      }
    }

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    console.warn('Could not read recent commit history, falling back to HEAD:', err.message);
    return [];
  }
}

function buildPluginsDay(matchedPlugins, statsObj, rankIndex) {
  const pluginsDay = {};
  for (const p of matchedPlugins) {
    const dl = statsObj?.[p.id]?.downloads;
    if (typeof dl === 'number') {
      pluginsDay[p.id] = {
        downloads: dl,
        rank: rankIndex.ranks.get(p.id) ?? null,
      };
    }
  }
  return pluginsDay;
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

  const lastExistingDate = existing.history[existing.history.length - 1].date;
  const recentCommits = await fetchStatsCommitsSince(lastExistingDate);
  const missingCommits = recentCommits.filter((c) => c.date > lastExistingDate);

  const historyByDate = new Map(existing.history.map((snap) => [snap.date, snap]));
  let latestStats = null;
  let latestRankIndex = null;
  let latestCommitMeta = {
    sha: existing.sourceCommit || null,
    date: new Date().toISOString().slice(0, 10),
  };

  if (missingCommits.length > 0) {
    console.log(
      `Fetching ${missingCommits.length} missing daily snapshot(s): ${missingCommits
        .map((c) => c.date)
        .join(', ')}`
    );

    const fetched = await runWithConcurrency(missingCommits, 4, async (commit) => {
      const stats = await fetchJsonWithRetry(
        `${OBSIDIAN_RAW_BASE}/${commit.sha}/community-plugin-stats.json`,
        { headers: { 'User-Agent': 'obsidian-plugin-dashboard-bot' } }
      );
      const rankIndex = buildRankIndex(stats);
      return { commit, stats, rankIndex };
    });

    for (const item of fetched) {
      historyByDate.set(item.commit.date, {
        date: item.commit.date,
        totalPlugins: item.rankIndex.totalPlugins,
        plugins: buildPluginsDay(matchedPlugins, item.stats, item.rankIndex),
      });
    }

    const lastFetched = fetched[fetched.length - 1];
    latestStats = lastFetched.stats;
    latestRankIndex = lastFetched.rankIndex;
    latestCommitMeta = lastFetched.commit;
  } else {
    // Refresh latest day from HEAD in case stats updated on the same day
    latestStats = await fetchJsonWithRetry(
      `${OBSIDIAN_RAW_BASE}/HEAD/community-plugin-stats.json`,
      { headers: { 'User-Agent': 'obsidian-plugin-dashboard-bot' } }
    );
    latestRankIndex = buildRankIndex(latestStats);
    const latestFromList = recentCommits[recentCommits.length - 1];
    latestCommitMeta = {
      sha: latestFromList?.sha || existing.sourceCommit || null,
      date: latestFromList?.date || new Date().toISOString().slice(0, 10),
    };

    historyByDate.set(latestCommitMeta.date, {
      date: latestCommitMeta.date,
      totalPlugins: latestRankIndex.totalPlugins,
      plugins: buildPluginsDay(matchedPlugins, latestStats, latestRankIndex),
    });
  }

  const nextHistory = Array.from(historyByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const ecosystem = {};
  let portfolioDownloads = 0;

  for (const p of matchedPlugins) {
    const dl = latestStats?.[p.id]?.downloads;
    if (typeof dl === 'number') {
      portfolioDownloads += dl;
      ecosystem[p.id] = computeEcosystemGap(dl, latestRankIndex, allPluginsById);
    }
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
      firstSeen: firstSeenById.get(p.id) || latestCommitMeta.date,
    }));

  const dataset = {
    generatedAt: new Date().toISOString(),
    sourceCommit: latestCommitMeta.sha || existing.sourceCommit || null,
    githubUsername: config.githubUsername,
    plugins: sortedPlugins,
    ecosystem,
    portfolioRankEquivalent: computeEcosystemGap(
      portfolioDownloads,
      latestRankIndex,
      allPluginsById
    ),
    history: nextHistory,
  };

  await writeHistoryFile(dataset);
  console.log(
    `Updated daily stats through ${latestCommitMeta.date}: ${sortedPlugins.length} plugins, ${portfolioDownloads} total downloads (${nextHistory.length} days total).`
  );
}

runDailyUpdate().catch((err) => {
  console.error('Daily update failed:', err);
  process.exit(1);
});
