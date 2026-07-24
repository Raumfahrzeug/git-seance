// Terminal rendering: the summoning ceremony and the formatted outputs.

import { s, createStyles } from './ansi.js';
import { CHANTS, STIRRINGS, GHOST_ART, pick } from './text.js';
import { shortHash } from './ghost.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (n) => Number(n.toFixed(6));

/**
 * Extract YYYY-MM-DD from an ISO-strict git date.
 * @param {string} iso
 */
export function formatDate(iso) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso ?? '');
  return match ? match[1] : iso;
}

/**
 * Render a single ghost as a "death certificate" card.
 * @param {object} ghost
 * @param {object} [styles]
 */
export function renderGhostCard(ghost, styles = s) {
  const { bold, cyan, dim, gray, magenta, red, yellow } = styles;
  const date = formatDate(ghost.killedBy.date);
  const code = ghost.lines
    .map((line) => `    ${dim(red('-'))} ${dim(cyan(line === '' ? ' ' : line))}`)
    .join('\n');

  return [
    `  ${magenta('☠')} ${bold(ghost.file)}${gray(':')}${ghost.startLine}`,
    '',
    code,
    '',
    `  ${gray('⚰  died in')}   ${yellow(ghost.killedBy.shortHash)}  “${ghost.killedBy.subject}”`,
    `  ${gray('killed by')}   ${bold(ghost.killedBy.author)}  ${gray('on')}  ${date}`,
    `  ${gray('laid to rest')}  ${ghost.size} line${ghost.size === 1 ? '' : 's'}`,
  ].join('\n');
}

/**
 * Render a compact table of ghosts.
 * @param {object[]} ghosts
 * @param {object} [styles]
 * @param {{ limit?: number }} [opts]
 */
export function renderGhostList(ghosts, styles = s, { limit = 40 } = {}) {
  const { bold, cyan, dim, gray, yellow } = styles;
  const shown = ghosts.slice(0, limit);
  const header = `  ${gray('#'.padStart(3))}   ${gray('commit')}   ${gray('grave')}   ${gray('preview')}`;
  const rows = shown.map((ghost, i) => {
    const preview = (ghost.lines[0] ?? '').trim().slice(0, 50);
    const grave = `${ghost.file}:${ghost.startLine}`;
    return [
      `  ${gray(String(i + 1).padStart(3))}   `,
      `${yellow(ghost.killedBy.shortHash)}   `,
      `${cyan(grave.padEnd(34))} `,
      `${dim(`(${ghost.size}L)`.padEnd(6))} `,
      gray(preview),
    ].join('');
  });

  const lines = [header, gray('  ' + '─'.repeat(78)), ...rows];
  if (ghosts.length > shown.length) {
    lines.push(dim(`  …and ${ghosts.length - shown.length} more restless spirits (use --limit)`));
  }
  lines.push('', dim(`  ${ghosts.length} ghost${ghosts.length === 1 ? '' : 's'} summoned from history.`));
  return lines.join('\n');
}

/**
 * Render the graveyard obituary statistics.
 * @param {object} stats
 * @param {object} [styles]
 */
export function renderObituary(stats, styles = s) {
  const { bold, cyan, dim, gray, magenta, yellow } = styles;
  const lines = [];
  lines.push(`  ${bold(magenta('🕯  The Obituary'))}`);
  lines.push('');
  lines.push(`  ${bold(String(stats.totalGhosts))} ${gray('ghosts')}    ${bold(String(stats.totalLines))} ${gray('lines lost to history')}`);
  lines.push('');

  if (stats.topFiles.length > 0) {
    lines.push(`  ${gray('Most haunted files:')}`);
    for (const [file, count] of stats.topFiles) {
      lines.push(`    ${yellow(String(count).padStart(5))}×  ${cyan(file)}`);
    }
    lines.push('');
  }

  if (stats.topKillers.length > 0) {
    lines.push(`  ${gray('Grim reapers (by lines killed):')}`);
    for (const [author, killed] of stats.topKillers) {
      lines.push(`    ${yellow(String(killed).padStart(7))} lines   ${bold(author)}`);
    }
    lines.push('');
  }

  if (stats.largest) {
    lines.push(`  ${gray('Largest single deletion:')}`);
    lines.push(
      `    ${cyan(stats.largest.file)}:${stats.largest.startLine} ` +
        dim(`(${stats.largest.size} lines, felled by ${stats.largest.killedBy.author})`),
    );
  }

  return lines.join('\n');
}

/**
 * Render a ghost's full biography as a born → lived → died timeline.
 * @param {object} bio the result of `biography()`
 * @param {object} [styles]
 */
export function renderBiography(bio, styles = s) {
  const { bold, cyan, dim, gray, magenta, red, yellow } = styles;
  const g = bio.ghost;
  const lines = [];

  lines.push(`  ${bold(magenta('⚰  The Life & Death of a Ghost'))}`);
  lines.push(
    `  ${magenta('☠')} ${bold(g.file)}${gray(':')}${g.startLine}  ` +
      dim(`(${g.size} line${g.size === 1 ? '' : 's'})`),
  );
  if (bio.anchor) lines.push(`  ${dim('traced by')}  ${gray(`“${bio.anchor.trim()}”`)}`);
  lines.push('');

  for (const line of g.lines) {
    lines.push(`    ${dim(red('-'))} ${dim(cyan(line === '' ? ' ' : line))}`);
  }
  lines.push('');
  lines.push(`  ${gray(`── its story ${'─'.repeat(40)}`)}`);
  lines.push('');

  const row = (icon, label, commit) => {
    const hash = commit.shortHash ?? shortHash(commit.hash);
    return (
      `   ${icon} ${label.padEnd(9)} ${yellow(hash)}   ` +
      `${cyan(formatDate(commit.date))}   ${bold(commit.author)}   ` +
      dim(`“${commit.subject}”`)
    );
  };

  if (bio.born) {
    lines.push(row('✦', 'BORN', bio.born));
  } else {
    lines.push(dim('   ✦ BORN      …its birth could not be traced; the anchor was lost to history.'));
  }
  for (const event of bio.events) {
    lines.push(gray('   │'));
    lines.push(row('✎', 'lived', event));
  }
  lines.push(gray('   │'));
  lines.push(row('☠', 'DIED', bio.death));
  lines.push('');

  const allCommits = [bio.born, ...bio.events, bio.death].filter(Boolean);
  const uniqueCommits = new Map(allCommits.map((c) => [c.hash, c]));
  const summary = [];
  if (bio.lifespanDays !== null) {
    summary.push(`lived ${bio.lifespanDays} day${bio.lifespanDays === 1 ? '' : 's'}`);
  }
  summary.push(`${uniqueCommits.size} commit${uniqueCommits.size === 1 ? '' : 's'}`);
  const souls = new Set([...uniqueCommits.values()].map((c) => c.author));
  summary.push(`${souls.size} soul${souls.size === 1 ? '' : 's'}`);
  lines.push(`  ${dim(summary.join(' · '))}`);

  return lines.join('\n');
}

/**
 * Build the ceremony as an ordered list of timed steps. Each step is
 * `{ wait, text }` — wait `wait` ms, then emit `text`. Playback and
 * recording both consume this, so the animation and the .cast never drift.
 * @param {object} ghost
 * @param {{ styles?: object, rng?: () => number }} [opts]
 * @returns {Array<{ wait: number, text: string }>}
 */
export function ceremonySteps(ghost, { styles = s, rng = Math.random } = {}) {
  const { cyan, dim, magenta } = styles;
  const steps = [];
  const push = (wait, text) => steps.push({ wait, text });

  push(0, '\n');
  push(340, dim(`  ${pick(STIRRINGS, rng)}`) + '\n');
  push(260, dim(`  ${pick(CHANTS, rng)}`) + '\n');
  push(260, dim(`  ${pick(CHANTS, rng)}`) + '\n');

  const artLines = GHOST_ART.split('\n');
  push(440, cyan(artLines[0]) + '\n');
  for (let i = 1; i < artLines.length; i += 1) push(110, cyan(artLines[i]) + '\n');

  push(400, '\n' + magenta('  ✦ A ghost materializes from the object store… ✦') + '\n');
  push(320, '\n' + renderGhostCard(ghost, styles) + '\n');
  push(0, '\n');

  return steps;
}

/**
 * Perform the full summoning ceremony for one ghost.
 * @param {object} ghost
 * @param {{ styles?: object, stream?: NodeJS.WriteStream, animate?: boolean, rng?: () => number }} [opts]
 */
export async function ceremony(
  ghost,
  { styles = s, stream = process.stdout, animate = true, rng = Math.random } = {},
) {
  const steps = ceremonySteps(ghost, { styles, rng });
  for (const { wait, text } of steps) {
    if (animate && wait > 0) await sleep(wait);
    stream.write(text);
  }
}

/**
 * Render the ceremony as an asciinema v2 recording (a `.cast` document).
 * Deterministic for a given ghost + rng, so the demo can be committed.
 * @param {object} ghost
 * @param {{ styles?: object, rng?: () => number, width?: number, height?: number, tail?: number }} [opts]
 * @returns {string} the contents of a `.cast` file
 */
export function renderCast(
  ghost,
  { styles, rng = Math.random, width = 80, height = 26, tail = 2 } = {},
) {
  const castStyles = styles ?? createStyles({ enabled: true });
  const steps = ceremonySteps(ghost, { styles: castStyles, rng });

  const header = JSON.stringify({
    version: 2,
    width,
    height,
    env: { TERM: 'xterm-256color', SHELL: '/bin/bash' },
  });

  const events = [];
  let t = 0;
  for (const { wait, text } of steps) {
    t += wait / 1000;
    events.push(`[${round(t)}, "o", ${JSON.stringify(text)}]`);
  }
  t += tail; // let the final frame linger before the recording ends
  events.push(`[${round(t)}, "o", ""]`);

  return `${header}\n${events.join('\n')}\n`;
}
