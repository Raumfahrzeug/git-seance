// Public API: summon, list, search, and the obituary.

import { isRepo, readCommits, repoRoot } from './git.js';
import { parseDeletedBlocks } from './diff.js';
import { makeGhost } from './ghost.js';

export { makeGhost, shortHash } from './ghost.js';
export { parseDeletedBlocks } from './diff.js';

/**
 * Guard: throw a friendly error when we are not inside a git repository.
 * @param {string} cwd
 */
function assertRepo(cwd) {
  if (!isRepo({ cwd })) {
    const err = new Error('Not a git repository — git-séance needs a repo to haunt.');
    err.code = 'ENOTAREPO';
    throw err;
  }
}

/**
 * Collect every ghost in the scanned history, newest death first.
 * @param {{ cwd?: string, maxCommits?: number, minLines?: number }} [opts]
 * @returns {ReturnType<typeof makeGhost>[]}
 */
export function collectGhosts({ cwd = process.cwd(), maxCommits = 2000, minLines = 1 } = {}) {
  assertRepo(cwd);
  const commits = readCommits({ cwd, maxCommits });
  const ghosts = [];
  for (const { commit, patch } of commits) {
    for (const block of parseDeletedBlocks(patch)) {
      if (block.lines.length >= minLines) ghosts.push(makeGhost(block, commit));
    }
  }
  return ghosts;
}

/**
 * Summon one random ghost. Returns null when the graveyard is empty.
 * @param {{ rng?: () => number, minLines?: number } & Parameters<typeof collectGhosts>[0]} [opts]
 */
export function summon({ rng = Math.random, minLines = 2, ...rest } = {}) {
  const ghosts = collectGhosts({ minLines, ...rest });
  if (ghosts.length === 0) return null;
  const index = Math.min(ghosts.length - 1, Math.floor(rng() * ghosts.length));
  return ghosts[index];
}

/**
 * Search ghosts by content or file path (case-insensitive).
 * @param {{ query: string, limit?: number } & Parameters<typeof collectGhosts>[0]} opts
 */
export function search({ query, limit = 25, ...rest }) {
  const q = String(query).toLowerCase();
  const ghosts = collectGhosts({ minLines: 1, ...rest });
  return ghosts
    .filter((g) => g.code.toLowerCase().includes(q) || g.file.toLowerCase().includes(q))
    .slice(0, limit);
}

/** Count occurrences of each value. @param {string[]} values */
function tally(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** Turn a Map into the top-N [key, value] pairs, descending by value. */
function topEntries(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

/**
 * Compute the graveyard statistics shown by the obituary.
 * @param {{ topN?: number } & Parameters<typeof collectGhosts>[0]} [opts]
 */
export function obituary({ topN = 5, ...rest } = {}) {
  const ghosts = collectGhosts({ minLines: 1, ...rest });
  const totalLines = ghosts.reduce((sum, g) => sum + g.size, 0);

  const fileCounts = tally(ghosts.map((g) => g.file));
  const linesByKiller = new Map();
  for (const g of ghosts) {
    const key = g.killedBy.author || 'unknown';
    linesByKiller.set(key, (linesByKiller.get(key) ?? 0) + g.size);
  }

  const largest = ghosts.reduce((max, g) => (max === null || g.size > max.size ? g : max), null);

  return {
    totalGhosts: ghosts.length,
    totalLines,
    topFiles: topEntries(fileCounts, topN),
    topKillers: topEntries(linesByKiller, topN),
    largest,
  };
}

export { repoRoot };
