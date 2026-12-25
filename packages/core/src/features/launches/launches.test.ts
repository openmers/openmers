import { describeOnTargets, expectExactlyOneWinner } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import type { CatalogCtx } from "../catalog"
import { createDefaultChannel, loadChannels } from "../channels"
import { createPriceList, listPriceLists } from "../pricing"
import { createPromotion, getPromotion } from "../promotions"
import {
  createLaunch,
  deleteLaunch,
  endLaunch,
  getLaunch,
  type LaunchFields,
  runDueLaunches,
  scheduleLaunch,
  unscheduleLaunch,
  updateLaunch,
} from "."

const NOW = Date.UTC(2026, 11, 25, 12)
const HOUR = 3_600_000

describeOnTargets("launches", (getDb) => {
  async function setup() {
    const db = getDb()
    const purged: string[] = []
    const platform = {
      ...sqlitePlatform(db),
      purge: async (tags: readonly string[]) => void purged.push(...tags),
    }
    await createDefaultChannel(platform, { publicId: "chn_1", code: "main", domain: "a.test" }, NOW)
    const channel = (await loadChannels(platform))[0]
    if (!channel) throw new Error("no channel")
    const at = (now: number) =>
      ({
        platform,
        channel,
        actor: { type: "admin", id: 1, permissions: new Set() },
        now,
        requestId: "req",
        lang: "en",
      }) as unknown as CatalogCtx
    const ctx = at(NOW)
    const setTheme = (settings: Record<string, unknown>, draft: unknown = null) =>
      db
        .prepare("UPDATE theme_settings SET settings = ?, draft = ?, version = version + 1")
        .run(JSON.stringify(settings), draft && JSON.stringify(draft))
    const theme = (column = "settings") =>
      JSON.parse(db.prepare(`SELECT ${column} FROM theme_settings`).pluck().get() as string)
    const promo = (await createPromotion(ctx, { name: "Winter", enabled: false })).publicId
    const list = await createPriceList(ctx, {
      name: "Winter prices",
      currency: "USD",
      type: "sale",
      includesTax: true,
    })
    const fields: LaunchFields = {
      name: "Winter sale",
      startsAt: NOW + HOUR,
      endsAt: NOW + 5 * HOUR,
      promotions: [promo],
      priceLists: [list.publicId],
      theme: { primaryColor: "#aa0000", accentColor: "#ffeeee" },
    }
    const dates = async () => {
      const promotion = await getPromotion(ctx, promo)
      const found = (await listPriceLists(ctx)).find((item) => item.publicId === list.publicId)
      return [
        [promotion?.enabled, promotion?.startsAt, promotion?.endsAt],
        [found?.startsAt, found?.endsAt],
      ]
    }
    return { at, ctx, platform, purged, setTheme, theme, promo, list, fields, dates }
  }

  it("starts and ends everything together and keeps what was changed meanwhile", async () => {
    const s = await setup()
    s.setTheme({ primaryColor: "#000000", backgroundColor: "#ffffff" }, { primaryColor: "#000000" })
    const { publicId, status } = await createLaunch(s.ctx, s.fields)
    expect(status).toBe("draft")
    expect(await scheduleLaunch(s.ctx, publicId)).toMatchObject({ status: "scheduled" })
    expect(await s.dates()).toEqual([
      [true, NOW + HOUR, NOW + 5 * HOUR],
      [NOW + HOUR, NOW + 5 * HOUR],
    ])
    expect(await runDueLaunches(s.platform, NOW)).toBe(0)
    expect(s.theme().primaryColor).toBe("#000000")

    s.purged.length = 0
    expect(await runDueLaunches(s.platform, NOW + HOUR)).toBe(1)
    expect(await runDueLaunches(s.platform, NOW + HOUR)).toBe(0)
    expect(s.theme()).toEqual({
      primaryColor: "#aa0000",
      accentColor: "#ffeeee",
      backgroundColor: "#ffffff",
    })
    // A saved draft moves along where it held the same, or publishing it would bring the old color back.
    expect(s.theme("draft")).toEqual({ primaryColor: "#aa0000", accentColor: "#ffeeee" })
    expect(s.purged).toEqual(["shell", expect.any(String), `pl:${s.list.publicId}`])

    s.setTheme({ ...s.theme(), accentColor: "#00ff00" })
    expect(await runDueLaunches(s.platform, NOW + 5 * HOUR)).toBe(1)
    expect(s.theme()).toEqual({
      primaryColor: "#000000",
      accentColor: "#00ff00",
      backgroundColor: "#ffffff",
    })
    const later = s.at(NOW + 6 * HOUR)
    expect(await getLaunch(later, publicId)).toMatchObject({
      status: "ended",
      promotions: [{ name: "Winter" }],
    })
    await deleteLaunch(later, publicId)
    await expect(getLaunch(later, publicId)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it("starts at once without a start, and ends early or stays for good", async () => {
    const s = await setup()
    s.setTheme({ primaryColor: "#000000" })
    const { publicId } = await createLaunch(s.ctx, { ...s.fields, startsAt: null })
    expect(await scheduleLaunch(s.ctx, publicId)).toMatchObject({ status: "active", startsAt: NOW })
    expect(s.theme().primaryColor).toBe("#aa0000")
    await expect(updateLaunch(s.ctx, { publicId, promotions: [] })).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
    const moved = await updateLaunch(s.ctx, { publicId, name: "Longer", endsAt: NOW + 7 * HOUR })
    expect(moved).toMatchObject({ name: "Longer", status: "active", endsAt: NOW + 7 * HOUR })
    expect(await s.dates()).toEqual([
      [true, NOW, NOW + 7 * HOUR],
      [NOW, NOW + 7 * HOUR],
    ])
    await expect(updateLaunch(s.ctx, { publicId, endsAt: NOW - 1 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(deleteLaunch(s.ctx, publicId)).rejects.toMatchObject({ code: "INVALID_STATE" })

    const soon = s.at(NOW + 60_000)
    const kept = await endLaunch(soon, { publicId, keep: true })
    expect(kept).toMatchObject({ status: "active", endsAt: null })
    expect(await s.dates()).toEqual([
      [true, NOW, null],
      [NOW, null],
    ])
    expect(await runDueLaunches(s.platform, NOW + 9 * HOUR)).toBe(0)

    const ended = await endLaunch(s.at(NOW + 10 * HOUR), { publicId, keep: false })
    expect(ended.status).toBe("ended")
    expect(s.theme()).toEqual({ primaryColor: "#000000" })
    expect((await s.dates())[0]).toEqual([true, NOW, NOW + 10 * HOUR])
  })

  it("switches its promotions and price lists off when it becomes a draft again", async () => {
    const s = await setup()
    const { publicId } = await createLaunch(s.ctx, s.fields)
    await scheduleLaunch(s.ctx, publicId)
    expect(await unscheduleLaunch(s.at(NOW + 1), publicId)).toMatchObject({ status: "draft" })
    expect(await s.dates()).toEqual([
      [false, null, null],
      [null, NOW + 1],
    ])
    expect(await runDueLaunches(s.platform, NOW + 2 * HOUR)).toBe(0)
    expect(await scheduleLaunch(s.at(NOW + 2), publicId)).toMatchObject({ status: "scheduled" })
    expect((await s.dates())[1]).toEqual([NOW + HOUR, NOW + 5 * HOUR])
  })

  it("keeps a scheduled launch on the calendar when it is changed", async () => {
    const s = await setup()
    const { publicId } = await createLaunch(s.ctx, s.fields)
    await scheduleLaunch(s.ctx, publicId)
    const change = { startsAt: NOW + 2 * HOUR, endsAt: null, priceLists: [] }
    expect(await updateLaunch(s.at(NOW + 1), { publicId, ...change })).toMatchObject({
      status: "scheduled",
      ...change,
    })
    expect(await s.dates()).toEqual([
      [true, NOW + 2 * HOUR, null],
      [null, NOW + 1],
    ])
    // Refused as a whole: nothing of it is written.
    const empty = { promotions: [], theme: {} }
    await expect(updateLaunch(s.ctx, { publicId, ...empty })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    expect((await s.dates())[0]).toEqual([true, NOW + 2 * HOUR, null])
    expect(await runDueLaunches(s.platform, NOW + HOUR)).toBe(0)
    expect(await runDueLaunches(s.platform, NOW + 2 * HOUR)).toBe(1)
  })

  it("lets one of two launches scheduled at the same moment have a shared price list", async () => {
    const s = await setup()
    const fields = { ...s.fields, promotions: [] }
    const a = await createLaunch(s.ctx, fields)
    const b = await createLaunch(s.ctx, { ...fields, startsAt: NOW + 2 * HOUR })
    const results = await Promise.allSettled([
      scheduleLaunch(s.ctx, a.publicId),
      scheduleLaunch(s.ctx, b.publicId),
    ])
    const winner = expectExactlyOneWinner(results, "CONFLICT")
    expect((await s.dates())[1]).toEqual([winner.startsAt, winner.endsAt])
    const loser = winner.publicId === a.publicId ? b : a
    expect(await getLaunch(s.ctx, loser.publicId)).toMatchObject({ status: "draft" })
  })

  it("is a draft again when one of its dates cannot be written", async () => {
    const s = await setup()
    const { publicId } = await createLaunch(s.ctx, s.fields)
    const purge = () => Promise.reject(new Error("cache is down"))
    const broken = { ...s.ctx, platform: { ...s.platform, purge } }
    await expect(scheduleLaunch(broken, publicId)).rejects.toThrow("cache is down")
    expect(await getLaunch(s.ctx, publicId)).toMatchObject({
      status: "draft",
      startsAt: NOW + HOUR,
    })
    expect((await s.dates())[0]).toEqual([false, null, null])
    expect(await scheduleLaunch(s.ctx, publicId)).toMatchObject({ status: "scheduled" })
  })

  it("refuses what cannot work before anything changes", async () => {
    const s = await setup()
    const make = async (change: Partial<LaunchFields>) =>
      (await createLaunch(s.ctx, { ...s.fields, ...change })).publicId
    const code = async (publicId: string) =>
      scheduleLaunch(s.ctx, publicId).then(
        () => "ok",
        (error) => error.code,
      )
    const nothing = { promotions: [], priceLists: [], theme: {} }
    expect(await code(await make(nothing))).toBe("INVALID_INPUT")
    expect(await code(await make({ startsAt: null, endsAt: NOW - 1 }))).toBe("INVALID_INPUT")
    expect(await code(await make({ promotions: ["prm_gone"] }))).toBe("CONFLICT")
    const base = { name: "Base", currency: "USD", type: "base" as const, includesTax: true }
    const { publicId } = await createPriceList(s.ctx, base)
    expect(await code(await make({ priceLists: [publicId] }))).toBe("INVALID_INPUT")
    expect((await s.dates())[0]).toEqual([false, null, null])

    expect(await code(await make({}))).toBe("ok")
    expect(await code(await make({ priceLists: [], theme: {} }))).toBe("CONFLICT")
    const color = { ...nothing, theme: { primaryColor: "#123456" } }
    expect(await code(await make(color))).toBe("CONFLICT")
    expect(await code(await make({ ...color, startsAt: NOW + 5 * HOUR, endsAt: null }))).toBe("ok")
  })
})
