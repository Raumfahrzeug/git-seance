// Atmospheric flavor text for the summoning ceremony.
// `pick` accepts an injectable RNG so tests stay deterministic.

export const GHOST_ART = [
  '      .-.',
  "     (o o)",
  '     | O |',
  "     |   |",
  '     `~~~`',
].join('\n');

export const CHANTS = [
  'By the hashes of commits long merged...',
  'By the diffs the living have forgotten...',
  'By the force-push no one dared revert...',
  'I call forth what the rebase consumed...',
  'From the depths of unreachable objects...',
  'By semicolons removed without a trace...',
  'By the TODO that never got done...',
  'Hear me, spirit of the deleted line...',
];

export const STIRRINGS = [
  'A presence stirs in the object store...',
  'The reflog whispers a forgotten name...',
  'Something cold brushes against HEAD...',
  'The working tree grows quiet...',
  'A chill rolls through your terminal...',
  'Distant merge conflicts echo in the dark...',
];

export const EPITAPHS = [
  'Here lies code, deleted but never debugged.',
  'It worked on the author’s machine. It works nowhere now.',
  'Removed in a commit titled "cleanup".',
  'No tests mourned its passing.',
  'It was "temporarily" commented out, then deleted.',
  'Died doing what it loved: never being called.',
  'Refactored into oblivion.',
  'Survived three reviewers, but not the fourth.',
];

export const OBITUARY_HEADERS = [
  'Cause of death: insufficient unit tests.',
  'Cause of death: a 2am "quick fix".',
  'Cause of death: somebody said "we don’t need that".',
  'Cause of death: cargo-culted from Stack Overflow, then removed.',
];

/**
 * Pick a random element.
 * @template T
 * @param {readonly T[]} arr
 * @param {() => number} [rng] a function returning [0, 1)
 * @returns {T}
 */
export function pick(arr, rng = Math.random) {
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new RangeError('pick() requires a non-empty array');
  }
  const index = Math.min(arr.length - 1, Math.floor(rng() * arr.length));
  return arr[index];
}

/**
 * A tiny seedable RNG (mulberry32) for reproducible ceremonies in tests/demos.
 * @param {number} seed
 * @returns {() => number}
 */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
