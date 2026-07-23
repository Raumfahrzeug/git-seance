// Terminal rendering: the summoning ceremony and the formatted outputs.

import { s } from './ansi.js';
import { CHANTS, STIRRINGS, GHOST_ART, pick } from './text.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
 * Perform the full summoning ceremony for one ghost.
 * @param {object} ghost
 * @param {{ styles?: object, stream?: NodeJS.WriteStream, animate?: boolean, rng?: () => number }} [opts]
 */
export async function ceremony(
  ghost,
  { styles = s, stream = process.stdout, animate = true, rng = Math.random } = {},
) {
  const { cyan, dim, magenta } = styles;
  const write = (text) => stream.write(text);
  const step = animate ? 200 : 0;

  write('\n');
  write(dim(`  ${pick(STIRRINGS, rng)}`) + '\n');
  if (animate) await sleep(step * 2);

  for (let i = 0; i < 2; i += 1) {
    if (animate) await sleep(step);
    write(dim(`  ${pick(CHANTS, rng)}`) + '\n');
  }

  if (animate) await sleep(step * 2);
  for (const artLine of GHOST_ART.split('\n')) {
    write(cyan(artLine) + '\n');
    if (animate) await sleep(90);
  }

  if (animate) await sleep(step);
  write('\n');
  write(magenta('  ✦ A ghost materializes from the object store… ✦') + '\n');
  write('\n');
  write(renderGhostCard(ghost, styles) + '\n');
  write('\n');
}
