import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectGhosts, summon, search, obituary, biography, chooseAnchor } from '../src/index.js';

const IDENTITY = ['-c', 'user.name=Gravekeeper', '-c', 'user.email=gravekeeper@seance.test'];

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
}

/** Create a throwaway repo, run `fn`, then clean up. */
function withTempRepo(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'seance-'));
  try {
    git(dir, 'init', '--quiet');
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

function commit(dir, message) {
  git(dir, 'add', '-A');
  git(dir, ...IDENTITY, 'commit', '--quiet', '-m', message);
}

/** Commit with a forged author/committer date, so lifespans are testable. */
function commitAt(dir, message, isoDate, author = 'Gravekeeper') {
  git(dir, 'add', '-A');
  execFileSync(
    'git',
    ['-c', `user.name=${author}`, '-c', 'user.email=gravekeeper@seance.test', 'commit', '--quiet', '-m', message],
    {
      cwd: dir,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, GIT_AUTHOR_DATE: isoDate, GIT_COMMITTER_DATE: isoDate },
    },
  );
}

/** Build a repo with a known deletion, then exercise the whole pipeline. */
function buildHauntedRepo(dir) {
  writeFileSync(
    join(dir, 'app.js'),
    [
      'function legacyHelper(x) {',
      '  // TODO: remove this ancient thing',
      '  return x * 2;',
      '}',
      '',
      'function keepMe() {',
      '  return 42;',
      '}',
      '',
    ].join('\n'),
  );
  commit(dir, 'add app.js');

  // Delete the legacy helper — this creates the ghost.
  writeFileSync(
    join(dir, 'app.js'),
    ['function keepMe() {', '  return 42;', '}', ''].join('\n'),
  );
  commit(dir, 'cleanup: remove legacy helper');
}

test('collectGhosts finds code deleted in history', () => {
  withTempRepo((dir) => {
    buildHauntedRepo(dir);
    const ghosts = collectGhosts({ cwd: dir });

    assert.ok(ghosts.length > 0, 'expected at least one ghost');
    const legacy = ghosts.find((g) => g.code.includes('legacyHelper'));
    assert.ok(legacy, 'expected to find the deleted legacyHelper');
    assert.equal(legacy.file, 'app.js');
    assert.equal(legacy.killedBy.author, 'Gravekeeper');
    assert.equal(legacy.killedBy.subject, 'cleanup: remove legacy helper');
    assert.ok(legacy.size >= 3, 'the helper was at least three lines');
  });
});

test('summon returns a ghost (deterministic with a seed)', () => {
  withTempRepo((dir) => {
    buildHauntedRepo(dir);
    const rng = () => 0; // always picks index 0
    const ghost = summon({ cwd: dir, rng, minLines: 1 });
    assert.ok(ghost, 'expected a summoned ghost');
    assert.ok(typeof ghost.code === 'string' && ghost.code.length > 0);
  });
});

test('search locates a ghost by its content', () => {
  withTempRepo((dir) => {
    buildHauntedRepo(dir);
    const matches = search({ cwd: dir, query: 'TODO' });
    assert.ok(matches.length > 0, 'expected the TODO ghost to match');
    assert.ok(matches.every((g) => g.code.toLowerCase().includes('todo')));
  });
});

test('obituary tallies the graveyard', () => {
  withTempRepo((dir) => {
    buildHauntedRepo(dir);
    const stats = obituary({ cwd: dir });
    assert.ok(stats.totalGhosts > 0);
    assert.ok(stats.totalLines >= 3);
    assert.ok(stats.topFiles.some(([file]) => file === 'app.js'));
    assert.ok(stats.topKillers.some(([author]) => author === 'Gravekeeper'));
    assert.ok(stats.largest && stats.largest.size >= 3);
  });
});

test('collectGhosts throws a friendly error outside a repo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seance-norepo-'));
  try {
    assert.throws(() => collectGhosts({ cwd: dir }), /not a git repository/i);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('chooseAnchor prefers a long identifier-starting line', () => {
  const anchor = chooseAnchor(['function a() {', '  const MAGIC_BEAN = 1;', '  return MAGIC_BEAN;', '}']);
  assert.equal(anchor, 'const MAGIC_BEAN = 1;');
});

test('biography traces a full life: born, lived, died', () => {
  withTempRepo((dir) => {
    writeFileSync(join(dir, 'a.js'), ['function a() {', '  const MAGIC_BEAN = 1;', '  return MAGIC_BEAN;', '}', ''].join('\n'));
    commitAt(dir, 'add a()', '2025-01-01T10:00:00+00:00', 'Alice');

    writeFileSync(join(dir, 'a.js'), ['function a() {', '  const MAGIC_BEAN = 1;', '  const MAGIC_BEAN = 1;', '  return MAGIC_BEAN;', '}', ''].join('\n'));
    commitAt(dir, 'duplicate bean', '2025-06-01T10:00:00+00:00', 'Bob');

    rmSync(join(dir, 'a.js'));
    commitAt(dir, 'remove a()', '2026-01-01T10:00:00+00:00', 'Carol');

    const bio = biography({ cwd: dir, query: 'MAGIC_BEAN' });
    assert.ok(bio, 'expected a biography');
    assert.equal(bio.anchor, 'const MAGIC_BEAN = 1;');
    assert.ok(bio.born, 'expected a birth commit');
    assert.equal(bio.born.subject, 'add a()');
    assert.equal(bio.born.author, 'Alice');
    assert.equal(bio.events.length, 1);
    assert.equal(bio.events[0].subject, 'duplicate bean');
    assert.equal(bio.events[0].author, 'Bob');
    assert.equal(bio.death.subject, 'remove a()');
    assert.equal(bio.death.author, 'Carol');
    assert.equal(bio.lifespanDays, 365);
  });
});
