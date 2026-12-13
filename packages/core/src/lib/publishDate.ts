/** Resolves the publish timestamp: explicit wins, otherwise stamp `now` on the first publish. */
export function resolvePublishedAt(
  status: string,
  stored: number | null,
  explicit: number | null | undefined,
  now: number,
): number | null {
  const date = explicit !== undefined ? explicit : stored
  // A published record without a date would be hidden, so clearing the field stamps it again.
  return date === null && status === "published" ? now : date
}
