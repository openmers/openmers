export type TextVariable = { name: string; label: string }

const escapeText = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  )

/** `{{email}}` → a block the editor moves and deletes as one; tags and unknown names stay as they are. */
export function withChips(html: string, variables: readonly TextVariable[]): string {
  return html.replace(/<[^>]*>|\{\{\s*(\w+)\s*\}\}/g, (written, name?: string) => {
    const variable = name && variables.find((item) => item.name === name)
    return variable
      ? `<span class="mceNonEditable" data-variable="${name}">${escapeText(variable.label)}</span>`
      : written
  })
}

/** Back to what is stored. */
export function withoutChips(html: string): string {
  return html.replace(/<span\b[^>]*\bdata-variable="(\w+)"[^>]*>[^<]*<\/span>/g, "{{$1}}")
}
