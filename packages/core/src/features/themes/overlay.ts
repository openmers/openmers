import { themeSettings } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { AtomicStatement, Platform } from "../../platform"
import { currentThemeId, themeState } from "./queries/themeState"

type Settings = Record<string, unknown>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** `values` over `from`; `null` takes a setting out. Only settings that still are `expected` move. */
export function moved(from: Settings, values: Settings, expected?: Settings): Settings {
  const next = { ...from }
  for (const [key, value] of Object.entries(values)) {
    if (expected && !same(from[key], expected[key] ?? undefined)) continue
    if (value === null || value === undefined) delete next[key]
    else next[key] = value
  }
  return next
}

/**
 * Statements that put `values` over the channel's published theme settings, and what the settings were
 * before. With `expected`, a setting somebody changed in the meantime is left as it is. A saved draft
 * moves along where it holds the same as the published settings, so that publishing it later does not
 * bring the old values back. The statement writes nothing when the settings changed since they were read;
 * the caller guards its own writes with the same `version`.
 */
export async function themeOverlay(
  p: Pick<Platform, "db">,
  input: { channelId: number; values: Settings; expected?: Settings; now: number },
): Promise<{
  before: Settings
  themeId: number
  version: number
  statements: AtomicStatement[]
} | null> {
  const { channelId, values, expected, now } = input
  if (!(await themeState(p, channelId)).theme) return null
  const { themeId } = await currentThemeId(p, channelId)
  await p.db
    .insert(themeSettings)
    .values({ channelId, themeId, settings: {}, version: 0, updatedAt: now })
    .onConflictDoNothing()
  const { settings } = await themeState(p, channelId)
  const { published, draft, version } = settings
  const next = {
    settings: moved(published, values, expected),
    draft: draft && moved(draft, values, expected ?? published),
    version: version + 1,
    updatedAt: now,
  }
  return {
    before: Object.fromEntries(Object.keys(values).map((key) => [key, published[key] ?? null])),
    themeId,
    version,
    statements: [
      p.db
        .update(themeSettings)
        .set(next)
        .where(
          and(
            eq(themeSettings.channelId, channelId),
            eq(themeSettings.themeId, themeId),
            eq(themeSettings.version, version),
          ),
        )
        .toSQL(),
    ],
  }
}
