import type { CartLineData } from "../queries/cartData"
import { effectiveDefinition } from "./schema"

/** What the product of a line calls its fields: key → label, for the ones that have a label. */
export function fieldLabels(
  line: Pick<CartLineData, "productPersonalization" | "variantPersonalization">,
  lang: string,
): Record<string, string> {
  const fields =
    effectiveDefinition(line.productPersonalization, line.variantPersonalization)?.fields ?? []
  return Object.fromEntries(
    fields.flatMap(({ key, label }) => {
      const text = typeof label === "object" ? (label[lang] ?? Object.values(label)[0]) : label
      return text ? [[key, text]] : []
    }),
  )
}
