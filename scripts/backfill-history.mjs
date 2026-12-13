import {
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

async function fetchStatsCommits(sinceDate) {
  const commits = [];
  let page = 1;
  const maxPages = 15;

  while (page <= maxPages) {
    const url = `${OBSIDIAN_API_BASE}/commits?path=community-plugin-stats.json&per_page=100&since=${encodeURIComponent(
      `${sinceDate}T00:00:00Z`
    )}&page=${page}`;
    const batch = await fetchJsonWithRetry(url, { headers: githubHeaders() });
    if (!Array.isArray(batch) || batch.length === 0) break;
    commits.push(...batch);
    if (batch.length < 100) break;
    page++;
  }

  // Deduplicate to latest commit per UTC date (YYYY-MM-DD)
  const byDate = new Map();
  for (const commit of commits) {
    const isoDate = commit?.commit?.committer?.date || commit?.commit?.author?.date;
    if (!isoDate) continue;
    const dayKey = isoDate.slice(0, 10);
    // Commits come newest-first, so keep the first seen commit per day
    if (!byDate.has(dayKey)) {
      byDate.set(dayKey, {
        date: dayKey,
        sha: commit.sha,
        committedAt: isoDate,
      });
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function runBackfill() {
  const config = await readConfig();
  console.log(`Discovering Obsidian plugins for "${config.githubUsername}"...`);
  const { matchedPlugins, allPluginsById } = await discoverPlugins(config);

  if (matchedPlugins.length === 0) {
    throw new Error(`No plugins found for githubUsername="${config.githubUsername}".`);
  }

  console.log(
    `Found ${matchedPlugins.length} plugins: ${matchedPlugins.map((p) => p.id).join(', ')}`
  );

  console.log(`Fetching daily commits since ${config.historyStartDate}...`);
  const dailyCommits = await fetchStatsCommits(config.historyStartDate);
  console.log(`Found ${dailyCommits.length} daily commits to inspect.`);

  const targetIds = matchedPlugins.map((p) => p.id);
  let completed = 0;

  const rawSnapshots = await runWithConcurrency(dailyCommits, 6, async (commit) => {
    const url = `${OBSIDIAN_RAW_BASE}/${commit.sha}/community-plugin-stats.json`;
    const stats = await fetchJsonWithRetry(url, {
      headers: { 'User-Agent': 'obsidian-plugin-dashboard-bot' },
    });

    const rankIndex = buildRankIndex(stats);
    const pluginsDay = {};
    let hasAnyTarget = false;

    for (const id of targetIds) {
      if (stats[id] && typeof stats[id].downloads === 'number') {
        hasAnyTarget = true;
        pluginsDay[id] = {
          downloads: stats[id].downloads,
          rank: rankIndex.ranks.get(id) ?? null,
        };
      }
    }

    completed++;
    if (completed % 15 === 0 || completed === dailyCommits.length) {
      console.log(`  Processed ${completed}/${dailyCommits.length} snapshots...`);
    }

    return {
      date: commit.date,
      sha: commit.sha,
      totalPlugins: rankIndex.totalPlugins,
      hasAnyTarget,
      plugins: pluginsDay,
      // Retain full rankIndex only for the latest commit to compute gaps
      rankIndex: commit === dailyCommits[dailyCommits.length - 1] ? rankIndex : null,
      stats: commit === dailyCommits[dailyCommits.length - 1] ? stats : null,
    };
  });

  const activeSnapshots = rawSnapshots.filter((s) => s.hasAnyTarget);
  if (activeSnapshots.length === 0) {
    throw new Error('None of the target plugins appeared in any fetched stats snapshot.');
  }

  // Compute firstSeen date per plugin
  const firstSeenById = new Map();
  for (const snap of activeSnapshots) {
    for (const id of Object.keys(snap.plugins)) {
      if (!firstSeenById.has(id)) {
        firstSeenById.set(id, snap.date);
      }
    }
  }

  const latestRaw = rawSnapshots[rawSnapshots.length - 1];
  const latestRankIndex = latestRaw.rankIndex;
  const latestStats = latestRaw.stats;

  const ecosystem = {};
  let portfolioDownloads = 0;

  for (const p of matchedPlugins) {
    const dl = latestStats?.[p.id]?.downloads ?? 0;
    portfolioDownloads += dl;
    ecosystem[p.id] = computeEcosystemGap(dl, latestRankIndex, allPluginsById);
  }

  const portfolioRankEquivalent = computeEcosystemGap(
    portfolioDownloads,
    latestRankIndex,
    allPluginsById
  );

  // Order plugins by current downloads descending
  const sortedPlugins = [...matchedPlugins]
    .sort((a, b) => (latestStats?.[b.id]?.downloads ?? 0) - (latestStats?.[a.id]?.downloads ?? 0))
    .map((p) => ({
      ...p,
      firstSeen: firstSeenById.get(p.id) || activeSnapshots[0].date,
    }));

  const dataset = {
    generatedAt: new Date().toISOString(),
    sourceCommit: latestRaw.sha,
    githubUsername: config.githubUsername,
    plugins: sortedPlugins,
    ecosystem,
    portfolioRankEquivalent,
    history: activeSnapshots.map((s) => ({
      date: s.date,
      totalPlugins: s.totalPlugins,
      plugins: s.plugins,
    })),
  };

  await writeHistoryFile(dataset);
  console.log(
    `Saved ${dataset.history.length} daily snapshots (${dataset.history[0].date} -> ${
      dataset.history[dataset.history.length - 1].date
    }) to public/data/history.json.`
  );
  console.log(`Total portfolio downloads: ${portfolioDownloads}`);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('backfill-history.mjs')) {
  runBackfill().catch((err) => {
    console.error('Backfill failed:', err);
    process.exit(1);
  });
}
