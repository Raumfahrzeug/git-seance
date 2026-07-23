// Parse a unified diff (produced with --unified=0) into blocks of deleted code.
// A "block" is a maximal run of consecutive removed lines within one hunk.

const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/**
 * Extract the old-file path from a `--- ` header line.
 * Returns null for `/dev/null` (a newly added file has no deleted content).
 * @param {string} value
 * @returns {string | null}
 */
function sourcePath(value) {
  let path = value.trim();
  if (path === '/dev/null') return null;
  if (path.startsWith('"') && path.endsWith('"')) path = path.slice(1, -1);
  if (path.startsWith('a/')) path = path.slice(2);
  return path;
}

/**
 * @typedef {{ file: string, startLine: number, lines: string[] }} DeletedBlock
 */

/**
 * Parse a single commit's patch into its deleted-code blocks.
 * @param {string} patch
 * @returns {DeletedBlock[]}
 */
export function parseDeletedBlocks(patch) {
  const lines = patch.split('\n');
  const blocks = [];

  let currentFile = null;
  let inHunk = false;
  let inBinary = false;
  let oldLine = 0;
  let open = null;

  const flush = () => {
    if (open && open.lines.length > 0) blocks.push(open);
    open = null;
  };

  for (const raw of lines) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;

    if (line.startsWith('diff --git')) {
      flush();
      currentFile = null;
      inHunk = false;
      inBinary = false;
      continue;
    }

    if (line.startsWith('GIT binary patch') || line.startsWith('Binary files')) {
      flush();
      inBinary = true;
      inHunk = false;
      continue;
    }
    if (inBinary) continue;

    if (line.startsWith('--- ')) {
      currentFile = sourcePath(line.slice(4));
      continue;
    }
    if (line.startsWith('+++ ')) continue;

    const hunk = HUNK_RE.exec(line);
    if (hunk) {
      flush();
      inHunk = true;
      oldLine = Number(hunk[1]);
      continue;
    }

    if (!inHunk) continue;

    if (line.startsWith('-')) {
      if (currentFile === null) continue;
      if (!open) open = { file: currentFile, startLine: oldLine, lines: [] };
      open.lines.push(line.slice(1));
      oldLine += 1;
    } else if (line.startsWith(' ')) {
      flush();
      oldLine += 1;
    } else if (line.startsWith('+')) {
      flush();
      // added lines do not advance the old-file line counter
    }
    // "\ No newline at end of file" and anything else is ignored.
  }

  flush();
  return blocks;
}
