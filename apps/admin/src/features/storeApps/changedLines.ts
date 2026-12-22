export type ChangedLines = {
  removed: string[]
  added: string[]
}

const lines = (text: string | null) => (text === null ? [] : text.replace(/\n$/, "").split("\n"))

/**
 * The lines that differ, without the equal start and end of both texts.
 * shortcut: two far-apart edits show as one block with the lines between; a full diff when files grow.
 */
export function changedLines(before: string | null, after: string | null): ChangedLines {
  const old = lines(before)
  const now = lines(after)
  let start = 0
  while (start < old.length && start < now.length && old[start] === now[start]) start += 1
  let end = 0
  while (
    end < old.length - start &&
    end < now.length - start &&
    old[old.length - 1 - end] === now[now.length - 1 - end]
  ) {
    end += 1
  }
  return {
    removed: old.slice(start, old.length - end),
    added: now.slice(start, now.length - end),
  }
}
