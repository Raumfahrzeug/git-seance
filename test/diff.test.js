import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDeletedBlocks } from '../src/diff.js';

const p = (lines) => lines.join('\n');

test('captures a single deletion block with file and line number', () => {
  const patch = p([
    'diff --git a/src/util.js b/src/util.js',
    'index 111..222 100644',
    '--- a/src/util.js',
    '+++ b/src/util.js',
    '@@ -10,3 +9,0 @@',
    '-const a = 1;',
    '-const b = 2;',
    '-const c = 3;',
  ]);

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].file, 'src/util.js');
  assert.equal(blocks[0].startLine, 10);
  assert.deepEqual(blocks[0].lines, ['const a = 1;', 'const b = 2;', 'const c = 3;']);
});

test('ignores added lines but keeps adjacent deletions grouped', () => {
  const patch = p([
    'diff --git a/f.js b/f.js',
    '--- a/f.js',
    '+++ b/f.js',
    '@@ -5,2 +5,3 @@',
    '-old1',
    '-old2',
    '+new1',
    '+new2',
    '+new3',
  ]);

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].lines, ['old1', 'old2']);
  assert.equal(blocks[0].startLine, 5);
});

test('separate hunks become separate blocks', () => {
  const patch = p([
    'diff --git a/f.js b/f.js',
    '--- a/f.js',
    '+++ b/f.js',
    '@@ -2 +1,0 @@',
    '-first',
    '@@ -20 +18,0 @@',
    '-second',
  ]);

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks.map((b) => b.lines), [['first'], ['second']]);
  assert.deepEqual(blocks.map((b) => b.startLine), [2, 20]);
});

test('produces nothing for a newly added file', () => {
  const patch = p([
    'diff --git a/new.js b/new.js',
    'new file mode 100644',
    '--- /dev/null',
    '+++ b/new.js',
    '@@ -0,0 +1,2 @@',
    '+hello',
    '+world',
  ]);

  assert.deepEqual(parseDeletedBlocks(patch), []);
});

test('captures the whole file when a file is deleted', () => {
  const patch = p([
    'diff --git a/gone.js b/gone.js',
    'deleted file mode 100644',
    '--- a/gone.js',
    '+++ /dev/null',
    '@@ -1,2 +0,0 @@',
    '-line one',
    '-line two',
  ]);

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].file, 'gone.js');
  assert.deepEqual(blocks[0].lines, ['line one', 'line two']);
});

test('does not mistake binary patch data for deletions', () => {
  const patch = p([
    'diff --git a/img.png b/img.png',
    'index 333..444 100644',
    'GIT binary patch',
    'literal 123',
    '-cMc#~thisLooksLikeADeletionButIsBase85',
    '-aMore-base85-data',
    '',
    'literal 0',
    'HcmV?d00001',
  ]);

  assert.deepEqual(parseDeletedBlocks(patch), []);
});

test('tolerates CRLF line endings', () => {
  const patch = [
    'diff --git a/f.js b/f.js',
    '--- a/f.js',
    '+++ b/f.js',
    '@@ -1 +0,0 @@',
    '-bye',
  ].join('\r\n');

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].lines, ['bye']);
});

test('handles multiple files in one patch', () => {
  const patch = p([
    'diff --git a/one.js b/one.js',
    '--- a/one.js',
    '+++ b/one.js',
    '@@ -1 +0,0 @@',
    '-alpha',
    'diff --git a/two.js b/two.js',
    '--- a/two.js',
    '+++ b/two.js',
    '@@ -3 +2,0 @@',
    '-beta',
  ]);

  const blocks = parseDeletedBlocks(patch);
  assert.equal(blocks.length, 2);
  assert.deepEqual(
    blocks.map((b) => [b.file, b.lines[0]]),
    [['one.js', 'alpha'], ['two.js', 'beta']],
  );
});

test('returns empty array for an empty patch', () => {
  assert.deepEqual(parseDeletedBlocks(''), []);
  assert.deepEqual(parseDeletedBlocks('\n\n'), []);
});
