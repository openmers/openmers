const RISKY_PREFIX = /^[=+\-@\t\r]/

/** One CSV cell; a leading formula character is quoted so a spreadsheet does not run it. */
export function csvCell(value: string): string {
  const guarded = RISKY_PREFIX.test(value) ? `'${value}` : value
  return /[",\n\r]/.test(guarded) ? `"${guarded.replaceAll('"', '""')}"` : guarded
}

/** Hands a file made in the browser to the user. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function downloadCsv(rows: readonly (readonly string[])[], filename: string): void {
  const text = rows.map((row) => row.map(csvCell).join(",")).join("\n")
  saveBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), filename)
}
