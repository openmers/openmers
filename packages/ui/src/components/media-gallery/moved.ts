/** The list with one item at another place; the same list when there is nothing to move. */
export function moved<T extends { id: string }>(items: T[], id: string, to: number): T[] {
  const item = items.find((entry) => entry.id === id)
  if (!item || to < 0 || to >= items.length || items[to] === item) return items
  const next = items.filter((entry) => entry !== item)
  next.splice(to, 0, item)
  return next
}
