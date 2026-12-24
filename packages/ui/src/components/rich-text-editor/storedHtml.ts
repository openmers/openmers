import { type TextVariable, withChips, withoutChips } from "./variableChips"

const NONE: readonly TextVariable[] = []

/** Stored HTML → what the editor shows. */
export function toEditor(html: string, variables = NONE): string {
  return withChips(html, variables)
}

/**
 * What the editor writes → what is stored. The editor keeps a paragraph inside every list item and
 * table cell; a lone one is dropped, as the shop would add its paragraph spacing there.
 */
export function toStored(html: string): string {
  const { body } = new DOMParser().parseFromString(html, "text/html")
  for (const holder of body.querySelectorAll("li, td, th")) {
    const paragraphs = holder.querySelectorAll(":scope > p")
    const [only] = paragraphs
    if (paragraphs.length === 1 && only && !only.hasAttributes())
      only.replaceWith(...only.childNodes)
  }
  for (const cell of body.querySelectorAll("td, th")) {
    for (const span of ["colspan", "rowspan"]) {
      if (cell.getAttribute(span) === "1") cell.removeAttribute(span)
    }
  }
  return withoutChips(body.innerHTML)
}
