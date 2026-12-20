import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../platform"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels/createDefaultChannel"
import { publishSettings, saveDraft } from "./settings"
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

  /** Seeded channel; `lose` runs `call` with the rival call landing between its read and its batch. */
  const raceSetup = async () => {
    const conn = getDb()
    const p = sqlitePlatform(conn)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main" }, NOW)
    const themePublicId = String(
      conn.prepare("SELECT public_id FROM themes WHERE id = 1").pluck().get(),
    )
    const version = () => conn.prepare("SELECT version FROM theme_settings").pluck().get() as number
    const audits = (action: string) =>
      conn.prepare("SELECT count(*) FROM audit_log WHERE action = ?").pluck().get(action)
    const lose = (rival: () => Promise<unknown>) => ({
      db: p.db,
      atomic: async (statements: Parameters<Platform["atomic"]>[0]) => {
        await rival()
        return p.atomic(statements)
      },
    })
    return { p, themePublicId, version, audits, lose }
  }

  it("a losing draft save is CONFLICT and leaves no audit row", async () => {
    const { p, themePublicId, version, audits, lose } = await raceSetup()
    const input = (color: string) => ({
      channelId: 1,
      themePublicId,
      settings: { color },
      expectedVersion: version(),
      actor: ACTOR,
    })
    const rival = input("red")
    const lost = await saveDraft(
      lose(() => saveDraft(p, rival, NOW)),
      input("blue"),
      NOW,
    ).catch((error: unknown) => error)
    expect(lost).toMatchObject({ code: "CONFLICT" })
    expect(audits("themes:settings.save_draft")).toBe(1)
  })

  it("a losing publish is CONFLICT and leaves no audit row", async () => {
    const { p, themePublicId, version, audits, lose } = await raceSetup()
    await saveDraft(
      p,
      { channelId: 1, themePublicId, settings: {}, expectedVersion: version(), actor: ACTOR },
      NOW,
    )
    const input = { channelId: 1, themePublicId, expectedVersion: version(), actor: ACTOR }
    const lost = await publishSettings(
      lose(() => publishSettings(p, input, NOW)),
      input,
      NOW,
    ).catch((error: unknown) => error)
    expect(lost).toMatchObject({ code: "CONFLICT" })
    expect(audits("themes:settings.publish")).toBe(1)
  })
})
