import type { Platform } from "../../platform"
import { moved } from "./overlay"
import { themeState } from "./queries/themeState"
import { type SaveDraftInput, saveDraft } from "./settings"
import { ThemeError } from "./types"

export type ChangeDraftInput = Pick<SaveDraftInput, "channelId" | "actor" | "requestId"> & {
  /** Settings to put in; `null` takes one out. */
  changes: Record<string, unknown>
}

/** Changes some settings of the draft and keeps the others; without a draft it starts from the live ones. */
export async function changeDraft(
  p: Pick<Platform, "db" | "atomic">,
  { changes, ...input }: ChangeDraftInput,
  now: number,
): Promise<{ themeId: string; version: number; settings: Record<string, unknown> }> {
  const { theme, settings } = await themeState(p, input.channelId)
  if (!theme) throw new ThemeError("NOT_FOUND", "channel has no theme")
  const next = moved(settings.draft ?? settings.published, changes)
  const { version } = await saveDraft(
    p,
    { ...input, themePublicId: theme.id, settings: next, expectedVersion: settings.version },
    now,
  )
  return { themeId: theme.id, version, settings: next }
}
