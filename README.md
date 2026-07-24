# git-séance 🔮

**Summon the dead code haunting your git repository.**

![license](https://img.shields.io/badge/license-MIT-2ea44f?style=flat-square) ![node](https://img.shields.io/badge/node-%3E%3D18-339933?style=flat-square) ![zero-deps](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)

Every repository is a graveyard. Every `git commit` buries something — a function
"cleaned up", a branch force-pushed into the void, a `TODO` deleted instead of done.
**git-séance** digs through your history, finds the code that was deleted, and raises
it from the grave — complete with a death certificate: *who killed it, in which
commit, and when.*

Zero dependencies. Pure Node.js + your existing `git`. Works on macOS, Linux, and Windows.

<p align="center">
  <img src="./demo.gif" alt="git-séance summoning ceremony animating in a terminal" width="560">
  <br>
  <em>The summoning ceremony — recorded with <code>seance record</code> and rendered to a GIF.</em>
</p>

It's a joke, it's a vibe, and it's *weirdly useful* — `seance search` can actually
resurrect code you deleted by accident, and `seance blame` can show you exactly
how a piece of dead code lived and died.

<details>
<summary>The same ceremony, in plain text</summary>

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
    -   const conn = db.open({ legacy: true });
    -   if (!conn) {
    -     const conn = db.open({ legacy: true });
    -     return conn;
    -   }
    -   return conn;
    - }

  ⚰  died in   5e11389  “refactor: drop legacy connector”
  killed by   Carol  on  2026-03-10
  laid to rest  9 lines
```

</details>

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
seance blame "connectLegacy"  # trace a ghost's whole life: born → lived → died
seance obituary            # graveyard statistics
seance record --seed 666   # record the ceremony to an asciinema .cast file
```

### Options

| Flag | Description | Default |
| --- | --- | --- |
| `-n, --limit <n>` | Max ghosts to show for `list` / `search` | `40` |
| `--max-commits <n>` | How far back in history to dig | `2000` |
| `--min-lines <n>` | Smallest deletion worth summoning | `2` |
| `--seed <n>` | Deterministic RNG seed — a reproducible haunting | random |
| `--out <file>` | Output file for `seance record` | `seance.cast` |
| `--no-color` | Disable ANSI colors | auto |
| `--no-animate` | Skip the ceremony animation | auto (off when piped) |
| `-h, --help` | Show help | |
| `-v, --version` | Show version | |

### Examples

```bash
seance                          # who died here?
seance search "localStorage"    # did we really rip that out?
seance blame "connectLegacy"    # how did this code live and die?
seance obituary                 # tally the bodies
seance list --limit 10          # a quick glance at the crypt
seance record --seed 666        # cut a reproducible asciinema demo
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

### Trace a ghost's whole life (`blame`)

`seance blame` doesn't just show a corpse — it reconstructs the biography. It picks a
distinctive line from the dead code and runs git's pickaxe search (`git log -S`) to find
every commit that line was born in, edited by, and finally killed in:

```
  ⚰  The Life & Death of a Ghost
  ☠ server.js:1  (9 lines)
  traced by  “const conn = db.open({ legacy: true });”

    - function connectLegacy(db) {
    -   const conn = db.open({ legacy: true });
    -   if (!conn) {
    -     const conn = db.open({ legacy: true });
    -     return conn;
    -   }
    -   return conn;
    - }

  ── its story ────────────────────────────────────────

   ✦ BORN      b8e0aff   2025-01-01   Alice   “feat: add legacy connector”
   │
   ✎ lived     64a8643   2025-08-20   Bob     “fix: retry once on failure”
   │
   ☠ DIED      5e11389   2026-03-10   Carol   “refactor: drop legacy connector”

  lived 433 days · 3 commits · 3 souls
```

Pass a query (`seance blame "TODO"`) to trace a specific ghost, or run it bare to pick
one at random.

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

### Regenerating the demo GIF

The demo animation at the top of this README is generated from a committed asciinema
recording — no external services required:

```bash
# 1. record a deterministic ceremony (any repo with a ghost works)
seance record "connectLegacy" --seed 1337 --out demo.cast

# 2. render the .cast to an animated GIF (only Pillow needed)
python tools/render_cast.py demo.cast demo.gif
```

`seance record` writes a standard [asciinema v2](https://asciinema.org/docs/asciicast-v2)
`.cast`, so you can also play it live with `asciinema play demo.cast` or upload it to
asciinema.org. The Python renderer in `tools/` is a tiny append-only terminal replay
(since the ceremony emits no cursor movement) — git-séance draws its own demo.

## License

[MIT](./LICENSE) — raise the dead responsibly.
