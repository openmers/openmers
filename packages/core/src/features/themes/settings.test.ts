import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../platform"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels/createDefaultChannel"
import { saveDraft } from "./settings"
import { ThemeError } from "./types"

const NOW = 1_700_000_000_000
const ACTOR = { type: "system" as const }

describeOnTargets("theme settings draft", (getDb) => {
  it("a losing first-ever save is CONFLICT and leaves no audit row", async () => {
    const conn = getDb()
    const p = sqlitePlatform(conn)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main" }, NOW)
    const themePublicId = conn.prepare("SELECT public_id FROM themes WHERE id = 1").pluck().get()
    // The channel seed writes a settings row; without one the save takes the first-insert path.
    conn.prepare("DELETE FROM theme_settings").run()
    const input = (color: string) => ({
      channelId: 1,
      themePublicId: String(themePublicId),
      settings: { color },
      expectedVersion: 0,
      actor: ACTOR,
    })
    // The rival's first save lands between this call's pre-read and its insert.
    const racing: Pick<Platform, "db" | "atomic"> = {
      db: p.db,
      atomic: async (statements) => {
        await saveDraft(p, input("red"), NOW)
        return p.atomic(statements)
      },
    }
    const lost = await saveDraft(racing, input("blue"), NOW).catch((error: unknown) => error)
    expect(lost).toBeInstanceOf(ThemeError)
    expect(lost).toMatchObject({ code: "CONFLICT" })
    const count = (table: string) =>
      conn.prepare(`SELECT count(*) FROM ${table}`).pluck().get() as number
    expect(count("theme_settings")).toBe(1)
    expect(
      conn
        .prepare("SELECT count(*) FROM audit_log WHERE action = 'themes:settings.save_draft'")
        .pluck()
        .get(),
    ).toBe(1)
    expect(
      conn.prepare("SELECT json_extract(draft, '$.color') FROM theme_settings").pluck().get(),
    ).toBe("red")
  })
})
