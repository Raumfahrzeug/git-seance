// Zero-dependency ANSI styling with graceful fallback.
// Respects NO_COLOR (https://no-color.org), FORCE_COLOR, and TTY detection.

const ESC = '\x1b[';
const RESET = `${ESC}0m`;

/**
 * Decide whether the given stream can render ANSI colors.
 * @param {NodeJS.WriteStream} [stream]
 * @returns {boolean}
 */
export function supportsColor(stream = process.stdout) {
  if (process.env.NO_COLOR !== undefined) return false;
  if (process.env.FORCE_COLOR !== undefined && process.env.FORCE_COLOR !== '0') return true;
  if (process.platform === 'win32') return true; // modern Windows terminals handle ANSI
  return Boolean(stream && stream.isTTY);
}

const wrap = (code) => (text) => `${ESC}${code}m${text}${RESET}`;

/**
 * Build a set of style functions. When `enabled` is false every function
 * returns its input unchanged, so callers never need to branch.
 * @param {{ enabled?: boolean }} [opts]
 */
export function createStyles({ enabled = supportsColor() } = {}) {
  if (!enabled) {
    const identity = (text) => String(text);
    return new Proxy({}, { get: () => identity });
  }

  return {
    reset: (t) => `${t}`,
    bold: wrap('1'),
    dim: wrap('2'),
    italic: wrap('3'),
    underline: wrap('4'),
    black: wrap('30'),
    red: wrap('31'),
    green: wrap('32'),
    yellow: wrap('33'),
    blue: wrap('34'),
    magenta: wrap('35'),
    cyan: wrap('36'),
    gray: wrap('90'),
    white: wrap('97'),
    bgRed: wrap('41'),
    bgBlack: wrap('40'),
    /** True-color foreground. @param {string} t @param {[number,number,number]} rgb */
    rgb: (t, [r, g, b]) => `${ESC}38;2;${r};${g};${b}m${t}${RESET}`,
    /** Compose several styles left-to-right. */
    join: (...fns) => (t) => fns.reduce((acc, fn) => fn(acc), t),
  };
}

export const s = createStyles();
