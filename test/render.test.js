import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCast } from '../src/render.js';
import { seededRng } from '../src/text.js';

const ghost = {
  id: 'demo',
  file: 'app.js',
  startLine: 3,
  lines: ['function gone() {', '  return 1;', '}'],
  code: 'function gone() {\n  return 1;\n}',
  size: 3,
  killedBy: {
    hash: 'abcdef1234567890abcdef1234567890abcdef12',
    shortHash: 'abcdef1',
    author: 'Alice',
    email: 'alice@example.com',
    date: '2025-05-05T10:00:00+00:00',
    subject: 'remove gone()',
  },
};

test('renderCast emits a valid asciinema v2 document', () => {
  const cast = renderCast(ghost, { rng: seededRng(1) });
  const lines = cast.trim().split('\n');

  const header = JSON.parse(lines[0]);
  assert.equal(header.version, 2);
  assert.ok(header.width > 0 && header.height > 0);
  assert.equal(header.env.TERM, 'xterm-256color');

  const events = lines.slice(1).map((line) => JSON.parse(line));
  assert.ok(events.length > 0, 'expected output events');
  for (const event of events) {
    assert.equal(event.length, 3);
    assert.equal(typeof event[0], 'number');
    assert.equal(event[1], 'o');
    assert.equal(typeof event[2], 'string');
  }

  // timestamps must never go backwards
  for (let i = 1; i < events.length; i += 1) {
    assert.ok(events[i][0] >= events[i - 1][0], 'timestamps must be non-decreasing');
  }

  // the whole ceremony text should be reconstructable and include the code
  const fullText = events.map((e) => e[2]).join('');
  assert.ok(fullText.includes('function gone() {'));
  assert.ok(fullText.includes('A ghost materializes'));
});

test('renderCast is deterministic for a fixed seed', () => {
  const a = renderCast(ghost, { rng: seededRng(42) });
  const b = renderCast(ghost, { rng: seededRng(42) });
  assert.equal(a, b);
});
