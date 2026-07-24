// Public API: summon, list, search, and the obituary.

import { isRepo, readCommits, repoRoot, pickaxeCommits } from './git.js';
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

/**
 * Choose a distinctive anchor line from a deleted block to trace with the
 * pickaxe. Prefers longer lines that begin with an identifier character so
 * the value is safe to pass to `git log -S`.
 * @param {string[]} lines
 * @returns {string | null}
 */
export function chooseAnchor(lines) {
  const candidates = lines.map((l) => l.trim()).filter((l) => l.length >= 4);
  const identifiers = candidates.filter((l) => /^[A-Za-z_$]/.test(l));
  const safe = identifiers.length > 0 ? identifiers : candidates.filter((l) => !l.startsWith('-'));
  const pool = safe.length > 0 ? safe : candidates;
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => b.length - a.length)[0];
}

const MS_PER_DAY = 86400000;

/**
 * Reconstruct the full life of a ghost: birth, the commits that touched it,
 * and its death. Uses a representative anchor line and git's pickaxe search.
 * @param {{ query?: string, rng?: () => number, cwd?: string, maxCommits?: number, minLines?: number }} [opts]
 * @returns {{ ghost: object, anchor: string|null, born: object|null, events: object[], death: object, lifespanDays: number|null } | null}
 */
export function biography({ query, rng = Math.random, cwd = process.cwd(), maxCommits = 2000, minLines } = {}) {
  const ghost = query
    ? search({ cwd, maxCommits, query, limit: 1 })[0] ?? null
    : summon({ cwd, rng, maxCommits, minLines: minLines ?? 2 });
  if (!ghost) return null;

  const anchor = chooseAnchor(ghost.lines);
  let life = [];
  if (anchor) {
    try {
      life = pickaxeCommits({ cwd, string: anchor, file: ghost.file, maxCommits });
    } catch {
      life = [];
    }
  }

  const death = ghost.killedBy;
  const born = life.length > 0 ? life[0] : null;
  const events = life.filter((commit, i) => i > 0 && commit.hash !== death.hash);

  const bornTime = born ? Date.parse(born.date) : Number.NaN;
  const deathTime = Date.parse(death.date);
  const lifespanDays =
    born && Number.isFinite(bornTime) && Number.isFinite(deathTime)
      ? Math.round((deathTime - bornTime) / MS_PER_DAY)
      : null;

  return { ghost, anchor, born, events, death, lifespanDays };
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
