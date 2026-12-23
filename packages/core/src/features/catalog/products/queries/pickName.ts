/** Name in the requested language; otherwise the first translation, otherwise the code (admin normalized read). */
export function pickName(
  rows: ReadonlyArray<{ lang: string; name: string }>,
  lang: string,
  code: string,
) {
  return rows.find((row) => row.lang === lang)?.name ?? rows[0]?.name ?? code
}
