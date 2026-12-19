/** Order-insensitive multiset comparison: `setChannels` replaces the whole set. */
export function sameChannels(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false
  const sortedRight = [...right].sort()
  return [...left].sort().every((id, index) => id === sortedRight[index])
}
