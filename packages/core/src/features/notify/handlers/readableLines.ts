import {
  type PersonalizationRow,
  personalizationLabels,
  personalizationRows,
} from "../../../lib/personalization"
import type { Platform } from "../../../platform"
import { loadShopTexts, shopTextIn } from "../../settings"

type Stored = {
  personalization: Record<string, unknown> | null
  /** From `personalizationLabelsSql`. */
  personalizationLabels: string | null
}

/** Order lines with what the buyer filled in as rows, in the language of the order. */
export async function readableLines<T extends Stored>(
  p: Pick<Platform, "db">,
  order: { channelId: number; lang: string },
  lines: readonly T[],
): Promise<(Omit<T, keyof Stored> & { personalization: PersonalizationRow[] })[]> {
  const filled = lines.some((line) => line.personalization)
  const texts = filled ? await loadShopTexts(p.db, order.channelId) : {}
  return lines.map(({ personalization, personalizationLabels: stored, ...line }) => ({
    ...line,
    personalization: personalizationRows(
      personalization,
      personalizationLabels(stored, order.lang),
      order.lang,
      (text) => shopTextIn(texts, order.lang, text),
    ),
  }))
}
