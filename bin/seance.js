#!/usr/bin/env node
// git-séance — summon the dead code haunting your repository.

import { summon, search, obituary, collectGhosts, biography } from '../src/index.js';
import { ceremony, renderGhostList, renderObituary, renderBiography, renderCast } from '../src/render.js';
import { createStyles } from '../src/ansi.js';
import { seededRng } from '../src/text.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const VERSION = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'),
).version;

const HELP = `
  ${'git-séance'} 🔮  v${VERSION}
  Summon the dead code haunting your git repository.

  ${'USAGE'}
    seance [command] [options]

  ${'COMMANDS'}
    (none)            Summon a random ghost with a full ceremony
    summon            Same as above — raise one restless spirit
    list, ls          List every ghost found in history
    search <query>    Find ghosts whose code or path matches <query>
    blame [query]     Trace a ghost's whole life — born, lived, died
    obituary          Graveyard statistics: haunted files, grim reapers
    record [query]    Record the ceremony to an asciinema .cast file

  ${'OPTIONS'}
    -n, --limit <n>        Max ghosts to show for list/search  (default 40)
        --max-commits <n>  How far back to dig                 (default 2000)
        --min-lines <n>    Smallest deletion worth summoning   (default 2)
        --seed <n>         Deterministic RNG seed (reproducible séances)
        --out <file>       Output file for \`record\`            (default seance.cast)
        --no-color         Disable ANSI colors
        --no-animate       Skip the ceremony animation (--plain)
    -h, --help             Show this help
    -v, --version          Show version

  ${'EXAMPLES'}
    seance                       # who died here?
    seance search "TODO"         # find the ghosts of unfinished work
    seance blame "localStorage"  # how did this code live and die?
    seance obituary              # tally the bodies
    seance record --seed 666     # cut a reproducible asciinema demo
`;

const SHORT = { n: 'limit', h: 'help', v: 'version' };

/** Minimal, dependency-free argv parser. */
function parseArgs(argv) {
  const options = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith('--no-')) {
      options[arg.slice(5)] = false;
      continue;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        options[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          options[key] = next;
          i += 1;
        } else {
          options[key] = true;
        }
      }
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      const key = SHORT[arg.slice(1)] ?? arg.slice(1);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) {
        options[key] = next;
        i += 1;
      } else {
        options[key] = true;
      }
      continue;
    }
    positionals.push(arg);
  }
  return { positionals, options };
}

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * CLI entry point. Kept injectable so it can be driven from tests.
 * @param {string[]} argv process.argv.slice(2)
 * @param {{ stream?: NodeJS.WriteStream }} [deps]
 */
export async function main(argv, { stream = process.stdout } = {}) {
  const { positionals, options } = parseArgs(argv);
  const write = (text) => stream.write(text);

  if (options.version) {
    write(`${VERSION}\n`);
    return 0;
  }
  if (options.help || positionals[0] === 'help') {
    write(HELP + '\n');
    return 0;
  }

  const colorEnabled = options.color !== false;
  const styles = createStyles({ enabled: colorEnabled });
  const animate = options.animate !== false && Boolean(stream.isTTY) && colorEnabled;
  const rng = options.seed !== undefined ? seededRng(toInt(options.seed, 0)) : Math.random;

  const common = {
    cwd: process.cwd(),
    maxCommits: toInt(options['max-commits'], 2000),
  };

  const command = positionals[0] ?? 'summon';

  switch (command) {
    case 'summon': {
      const ghost = summon({
        ...common,
        rng,
        minLines: toInt(options['min-lines'], 2),
      });
      if (!ghost) {
        write(styles.dim('  The graveyard is silent. No ghosts here… yet.\n'));
        return 0;
      }
      await ceremony(ghost, { styles, stream, animate, rng });
      return 0;
    }

    case 'list':
    case 'ls': {
      const ghosts = collectGhosts({ ...common, minLines: 1 });
      if (ghosts.length === 0) {
        write(styles.dim('  The graveyard is silent. No ghosts here… yet.\n'));
        return 0;
      }
      write(renderGhostList(ghosts, styles, { limit: toInt(options.limit, 40) }) + '\n');
      return 0;
    }

    case 'search': {
      const query = positionals.slice(1).join(' ');
      if (!query) {
        stream.write('  search needs a query, e.g. `seance search TODO`\n');
        return 1;
      }
      const matches = search({ ...common, query, limit: toInt(options.limit, 40) });
      if (matches.length === 0) {
        write(styles.dim(`  No ghosts match “${query}”. The dead keep their secrets.\n`));
        return 0;
      }
      write(`  ${styles.magenta(`Found ${matches.length} ghost(s) matching “${query}”:`)}\n\n`);
      write(renderGhostList(matches, styles, { limit: toInt(options.limit, 40) }) + '\n');
      return 0;
    }

    case 'obituary': {
      const stats = obituary({ ...common, topN: 5 });
      if (stats.totalGhosts === 0) {
        write(styles.dim('  The graveyard is silent. No ghosts here… yet.\n'));
        return 0;
      }
      write(renderObituary(stats, styles) + '\n');
      return 0;
    }

    case 'blame': {
      const query = positionals.slice(1).join(' ') || undefined;
      const bio = biography({ ...common, query, rng });
      if (!bio) {
        write(styles.dim('  The graveyard is silent. No ghosts here… yet.\n'));
        return 0;
      }
      write(renderBiography(bio, styles) + '\n');
      return 0;
    }

    case 'record': {
      const query = positionals.slice(1).join(' ') || undefined;
      const ghost = query
        ? search({ ...common, query, limit: 1 })[0]
        : summon({ ...common, rng, minLines: toInt(options['min-lines'], 2) });
      if (!ghost) {
        stream.write('  Nothing to record — the graveyard is silent.\n');
        return 1;
      }
      const outFile = typeof options.out === 'string' && options.out ? options.out : 'seance.cast';
      const cast = renderCast(ghost, { rng });
      writeFileSync(outFile, cast, 'utf8');
      write(`  ${styles.magenta('✦')} Séance recorded to ${styles.cyan(outFile)}\n`);
      write(styles.dim(`  Play it with: asciinema play ${outFile}\n`));
      return 0;
    }

    default:
      stream.write(`  Unknown command: ${command}\n  Run \`seance --help\` to see what the dead can do.\n`);
      return 1;
  }
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  main(process.argv.slice(2)).catch((error) => {
    const message = error?.message ?? String(error);
    process.stderr.write(`\n  ✖ ${message}\n\n`);
    process.exit(1);
  });
}
