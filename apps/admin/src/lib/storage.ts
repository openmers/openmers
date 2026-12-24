// The one place that touches the browser's storage: reading the name alone throws where it is blocked.

/** A choice kept in this browser; null when there is none or storage is blocked. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Keeps a choice, `null` forgets it; where storage is blocked it lasts until the page is left. */
export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // blocked or full
  }
}
