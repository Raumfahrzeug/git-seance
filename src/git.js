// Thin wrapper over the git CLI. No libraries — just execFileSync.

import { execFileSync } from 'node:child_process';

// Real bytes, used to split git's OUTPUT. (Git produces these via %xNN below.)
const RECORD = '\x00COMMIT\x00'; // marks the start of each commit record
const FIELD = '\x1f'; // ASCII unit separator between header fields

// Git pretty-format escapes (literal text git expands to the bytes above).
// We cannot pass real NUL bytes as an argv entry, so we let git emit them.
const RECORD_FMT = '%x00COMMIT%x00';
const FIELD_FMT = '%x1f';

const MAX_BUFFER = 1024 * 1024 * 512; // 512 MB — large repos are fine

/**
 * Run a git command synchronously and return trimmed stdout.
 * @param {string[]} args
 * @param {{ cwd?: string }} [opts]
 * @returns {string}
 */
function git(args, { cwd = process.cwd() } = {}) {
  try {
    const out = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
    });
    return out.replace(/\r\n/g, '\n');
  } catch (error) {
    const stderr = (error.stderr ? String(error.stderr) : error.message).trim();
    const err = new Error(`git ${args[0]} failed: ${stderr}`);
    err.cause = error;
    throw err;
  }
}

/**
 * Confirm we are inside a git work tree.
 * @param {{ cwd?: string }} [opts]
 * @returns {boolean}
 */
export function isRepo({ cwd = process.cwd() } = {}) {
  try {
    const out = git(['rev-parse', '--is-inside-work-tree'], { cwd });
    return out.trim() === 'true';
  } catch {
    return false;
  }
}

/**
 * @param {{ cwd?: string }} [opts]
 * @returns {string} absolute path to the repository root
 */
export function repoRoot({ cwd = process.cwd() } = {}) {
  return git(['rev-parse', '--show-toplevel'], { cwd }).trim();
}

/**
 * Parse one raw commit chunk into a structured record.
 * @param {string} chunk
 * @returns {{ commit: object, patch: string }}
 */
function parseChunk(chunk) {
  const newlineIndex = chunk.indexOf('\n');
  const header = newlineIndex === -1 ? chunk : chunk.slice(0, newlineIndex);
  const patch = newlineIndex === -1 ? '' : chunk.slice(newlineIndex + 1);
  const [hash, author, email, date, subject] = header.split(FIELD);
  return {
    commit: {
      hash: hash ?? '',
      author: author ?? '',
      email: email ?? '',
      date: date ?? '',
      subject: subject ?? '',
    },
    patch,
  };
}

/**
 * Read commit history with per-commit unified diffs (0 context lines).
 * Newer commits come first, matching `git log`.
 * @param {{ cwd?: string, maxCommits?: number }} [opts]
 * @returns {Array<{ commit: object, patch: string }>}
 */
export function readCommits({ cwd = process.cwd(), maxCommits = 2000 } = {}) {
  const format = `${RECORD_FMT}%H${FIELD_FMT}%an${FIELD_FMT}%ae${FIELD_FMT}%ad${FIELD_FMT}%s`;
  const args = [
    'log',
    '--no-merges',
    '--unified=0',
    '--date=iso-strict',
    `--max-count=${maxCommits}`,
    `--pretty=format:${format}`,
  ];
  const out = git(args, { cwd });
  return out
    .split(RECORD)
    .filter((chunk) => chunk.length > 0)
    .map(parseChunk);
}

/**
 * Find the commits where a string's occurrence count changed in a file —
 * git's "pickaxe" search. Returned oldest-first, so the result reads as the
 * life story of a line: born, edited, killed.
 * @param {{ cwd?: string, string: string, file: string, maxCommits?: number }} opts
 * @returns {Array<{ hash: string, author: string, email: string, date: string, subject: string }>}
 */
export function pickaxeCommits({ cwd = process.cwd(), string, file, maxCommits = 2000 }) {
  if (!string) return [];
  const format = `${RECORD_FMT}%H${FIELD_FMT}%an${FIELD_FMT}%ae${FIELD_FMT}%ad${FIELD_FMT}%s`;
  const args = [
    'log',
    '--reverse',
    '--no-merges',
    `--max-count=${maxCommits}`,
    '--date=iso-strict',
    `--pretty=format:${format}`,
    `-S${string}`,
    '--',
    file,
  ];
  const out = git(args, { cwd });
  return out
    .split(RECORD)
    .filter((chunk) => chunk.length > 0)
    .map(parseChunk)
    .map((record) => record.commit);
}
