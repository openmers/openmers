import { createCollection, setMenu, updateAddressSettings, updateCollection } from "@openmers/core"
import { expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

it("names what a slug shows, and links to it the way the shop chose", async () => {
  const h = await harness()
  const ctx = {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_addresses",
    lang: "en",
  }
  const make = (name: string, slug: string) =>
    createCollection(ctx, { translations: [{ lang: "en", name, slug }] })
  const lamps = await make("Lamps", "lamps")
  // the slug of the harness product
  const same = await make("Same", "desk-lamp")
  await updateCollection(ctx, {
    publicId: lamps.publicId,
    version: 0,
    translations: [{ lang: "en", name: "Lamps", slug: "all-lamps" }],
    patch: {},
  })
  const place = async (input: object) => {
    const { status, json } = await h.call("place", { ...input })
    return status === 200 ? json : status
  }
  expect(await place({ slug: "desk-lamp" })).toEqual({ kind: "product", slug: "desk-lamp" })
  expect(await place({ slug: "desk-lamp", kind: "collection" })).toEqual({
    kind: "collection",
    slug: "desk-lamp",
  })
  expect(await place({ slug: "all-lamps" })).toEqual({ kind: "collection", slug: "all-lamps" })
  expect(await place({ slug: "lamps" })).toEqual({ kind: "collection", slug: "all-lamps" })
  expect(await place({ slug: "all-lamps", kind: "product" })).toBe(404)
  expect(await place({ slug: "nothing" })).toBe(404)

  await setMenu(ctx, {
    handle: "header",
    title: "Header",
    items: [
      { label: "Lamp", targetType: "product", target: h.product },
      { label: "Lamps", targetType: "collection", target: lamps.publicId },
      { label: "Same", targetType: "collection", target: same.publicId },
    ],
  })
  const links = async () =>
    ((await h.call("menu", { handle: "header" })).json.items as { href: string }[]).map(
      (item) => item.href,
    )
  const addresses = async () => (await h.call("channelInfo", {})).json.addresses
  expect(await addresses()).toEqual({ short: false, clashes: {} })
  expect(await links()).toEqual([
    "/products/desk-lamp",
    "/collections/all-lamps",
    "/collections/desk-lamp",
  ])

  await updateAddressSettings(h.platform, h.channel.id, { short: true }, NOW, { type: "system" })
  expect(await addresses()).toMatchObject({ short: true, clashes: { en: ["desk-lamp"] } })
  // the product has the short address both would like
  expect(await links()).toEqual(["/desk-lamp", "/all-lamps", "/collections/desk-lamp"])
})
