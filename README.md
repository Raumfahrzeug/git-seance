# git-séance 🔮

**Summon the dead code haunting your git repository.**

Every repository is a graveyard. Every `git commit` buries something — a function
"cleaned up", a branch force-pushed into the void, a `TODO` deleted instead of done.
**git-séance** digs through your history, finds the code that was deleted, and raises
it from the grave — complete with a death certificate: *who killed it, in which
commit, and when.*

Zero dependencies. Pure Node.js + your existing `git`. Works on macOS, Linux, and Windows.

```
  Something cold brushes against HEAD...
  By semicolons removed without a trace...
  I call forth what the rebase consumed...
      .-.
     (o o)
     | O |
     |   |
     `~~~`

  ✦ A ghost materializes from the object store… ✦

  ☠ server.js:1

    - function connectLegacy(db) {
    -   // FIXME: this whole block is cursed
    -   const conn = db.open({ legacy: true });
    -   return conn;
    - }

  ⚰  died in   49801cd  “refactor: drop legacy connector”
  killed by   Bob  on  2026-07-23
  laid to rest  6 lines
```

It's a joke, it's a vibe, and it's *weirdly useful* — `seance search` can actually
resurrect code you deleted by accident.

---

## Install

Requires **Node.js ≥ 18** and `git` on your `PATH`.

```bash
# from a clone of this repo
npm link          # exposes `seance` (and `git seance`) globally

# or just run it in place, no install
node bin/seance.js
```

## Usage

Run it from anywhere inside a git repository.

```bash
seance                     # summon one random ghost, with full ceremony
seance summon              # same thing — raise a single restless spirit
seance list                # roll call of every ghost in your history
seance search "TODO"       # find the ghosts of unfinished work
seance obituary            # graveyard statistics
```

### Options

| Flag | Description | Default |
| --- | --- | --- |
| `-n, --limit <n>` | Max ghosts to show for `list` / `search` | `40` |
| `--max-commits <n>` | How far back in history to dig | `2000` |
| `--min-lines <n>` | Smallest deletion worth summoning | `2` |
| `--seed <n>` | Deterministic RNG seed — a reproducible haunting | random |
| `--no-color` | Disable ANSI colors | auto |
| `--no-animate` | Skip the ceremony animation | auto (off when piped) |
| `-h, --help` | Show help | |
| `-v, --version` | Show version | |

### Examples

```bash
seance                          # who died here?
seance search "localStorage"    # did we really rip that out?
seance obituary                 # tally the bodies
seance list --limit 10          # a quick glance at the crypt
seance --seed 666               # the same ghost, every time
```

### The Obituary

`seance obituary` tallies the carnage:

```
  🕯  The Obituary

  137 ghosts    2043 lines lost to history

  Most haunted files:
       42×  src/api/client.js
       19×  src/utils/legacy.js

  Grim reapers (by lines killed):
        861 lines   Alice
        402 lines   Bob

  Largest single deletion:
    src/utils/legacy.js:88 (312 lines, felled by Alice)
```

## How it works

1. `git log --no-merges --unified=0` walks your history and yields each commit's diff
   with zero context lines.
2. Commits are split apart with a NUL-byte record separator (emitted by git itself via
   `%x00`), so commit subjects can never confuse the parser.
3. Each diff is parsed into **blocks of consecutively deleted lines** — one "ghost"
   per block — recording the file and line where it used to live.
4. Binary patches are detected and skipped, so base85 data is never mistaken for
   dead code.
5. The ceremony is animated with plain ANSI escape codes; colors and motion are
   automatically disabled when output is piped or `NO_COLOR` is set.

## Development

```bash
npm test        # runs the node:test suite (unit + integration)
```

The integration tests spin up throwaway git repositories in your temp directory,
commit and delete real code, then assert the ghosts are raised correctly. Nothing
leaves your machine.

## License

[MIT](./LICENSE) — raise the dead responsibly.
