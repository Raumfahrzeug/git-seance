// The ghost data model: a piece of deleted code plus the story of its death.

/**
 * @param {string} hash full commit hash
 * @returns {string} a short, displayable hash
 */
export function shortHash(hash) {
  return hash.slice(0, 7);
}

/**
 * Build a ghost from a deleted block and the commit that deleted it.
 * @param {import('./diff.js').DeletedBlock} block
 * @param {{ hash: string, author: string, email: string, date: string, subject: string }} commit
 */
export function makeGhost(block, commit) {
  const code = block.lines.join('\n');
  return {
    id: `${commit.hash}:${block.file}:${block.startLine}`,
    file: block.file,
    startLine: block.startLine,
    lines: block.lines,
    code,
    size: block.lines.length,
    killedBy: {
      hash: commit.hash,
      shortHash: shortHash(commit.hash),
      author: commit.author,
      email: commit.email,
      date: commit.date,
      subject: commit.subject,
    },
  };
}
