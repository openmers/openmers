import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../channels"
import { listShopTexts } from "../settings"
import {
  createOffer,
  deleteOffer,
  duplicateOffer,
  findShopOffer,
  getOffer,
  listOffers,
  listShopOffers,
  pauseOffer,
  publishOffer,
  recordOfferEvent,
  updateOffer,
} from "."
import type { OfferCtx } from "./types"

const NOW = Date.UTC(2026, 11, 31, 12)
const HOUR = 3_600_000

describeOnTargets("offers", (getDb) => {
  async function setup() {
    const platform = sqlitePlatform(getDb())
    await createDefaultChannel(platform, { publicId: "chn_1", code: "main", domain: "a.test" }, NOW)
    const channel = (await loadChannels(platform))[0]
    if (!channel) throw new Error("no channel")
    const actor = { type: "admin", id: 1, permissions: new Set() }
    const at = (now: number) =>
      ({ platform, channel, actor, now, requestId: "req", lang: "en" }) as unknown as OfferCtx
    const live = async (now = NOW) =>
      (await listShopOffers(platform, channel.id, now)).map(({ id }) => id)
    return { platform, channel, at, ctx: at(NOW), live }
  }

  it("shows a banner only between publishing and pausing, and only in its time", async () => {
    const { ctx, at, live, platform, channel } = await setup()
    const made = await createOffer(ctx, {
      kind: "banner",
      name: "New year",
      endsAt: NOW + 5 * HOUR,
      config: { text: "20% off", code: "NEW20" },
    })
    const { publicId } = made
    expect(made).toMatchObject({ status: "draft", config: { place: "top", ticker: false } })
    expect(await live()).toEqual([])
    expect((await findShopOffer(platform, channel.id, publicId))?.config).toMatchObject({
      text: "20% off",
    })

    expect((await publishOffer(ctx, publicId)).status).toBe("live")
    expect(await live()).toEqual([publicId])
    await updateOffer(ctx, { publicId, startsAt: NOW + HOUR })
    expect((await getOffer(ctx, publicId)).status).toBe("scheduled")
    expect(await live()).toEqual([])
    // an answer the shop keeps for some minutes has to know about it already
    expect(await live(NOW + HOUR - 60_000)).toEqual([publicId])
    expect(await live(NOW + 5 * HOUR)).toEqual([])
    expect((await getOffer(at(NOW + 5 * HOUR), publicId)).status).toBe("ended")

    expect((await pauseOffer(ctx, publicId)).status).toBe("paused")
    expect(await live(NOW + HOUR)).toEqual([])
    await expect(publishOffer(at(NOW + 6 * HOUR), publicId)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
  })

  it("changes only the settings that are sent, and names one that does not fit", async () => {
    const { ctx, platform, channel } = await setup()
    const { publicId } = await createOffer(ctx, {
      kind: "banner",
      name: "Shipping",
      config: { text: "Free shipping", buttonLabel: "Shop" },
      audience: { device: "mobile" },
    })
    const changed = await updateOffer(ctx, {
      publicId,
      config: { ticker: true },
      audience: { countries: ["TR"] },
    })
    expect(changed.config).toMatchObject({ text: "Free shipping", ticker: true })
    expect(changed.audience).toMatchObject({ device: "mobile", countries: ["TR"] })
    for (const [config, message] of [
      [{ txt: "x" }, /txt: banner has no such setting/],
      [{ background: "red" }, /^background: /],
      [{ buttonHref: "javascript:alert(1)" }, /^buttonHref: /],
      [{ buttonHref: "//evil.test" }, /^buttonHref: /],
    ] as const) {
      await expect(updateOffer(ctx, { publicId, config })).rejects.toThrow(message)
    }
    const texts = await listShopTexts(platform.db, channel.id)
    expect(texts.filter(({ kind }) => kind === "offer").map(({ text }) => text)).toEqual([
      "Free shipping",
      "Shop",
    ])
  })

  it("counts what visitors do with a live one, and forgets it when it is deleted", async () => {
    const { ctx, platform, channel } = await setup()
    const { publicId } = await createOffer(ctx, { kind: "banner", name: "A" })
    const count = (event: "view" | "click") =>
      recordOfferEvent(platform, { channelId: channel.id, publicId, event }, NOW)
    await count("view")
    await publishOffer(ctx, publicId)
    await count("view")
    await count("view")
    await count("click")
    expect((await getOffer(ctx, publicId)).stats).toEqual({ views: 2, clicks: 1, closes: 0 })

    const copy = await duplicateOffer(ctx, publicId)
    expect(copy).toMatchObject({ name: "A (2)", status: "draft", stats: { views: 0 } })
    await deleteOffer(ctx, publicId)
    expect((await listOffers(ctx, "banner")).map((offer) => offer.publicId)).toEqual([
      copy.publicId,
    ])
    expect(getDb().prepare("SELECT count(*) FROM offer_stats").pluck().get()).toBe(0)
  })
})
