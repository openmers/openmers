import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"

type Location = { publicId: string; name: string; channelPriority: number | null }

describe("admin stock locations", () => {
  it("creates, lists and renames a warehouse", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    const created = await h.call("stock/locations/create", { name: "Depot" }, cookie)
    expect(created.status).toBe(200)
    const { publicId } = (await created.json()) as { publicId: string }

    const renamed = await h.call(
      "stock/locations/rename",
      { publicId, name: "  Main depot  " },
      cookie,
    )
    expect(renamed.status).toBe(200)
    expect(await renamed.json()).toEqual({ ok: true, changed: true })

    const list = await h.call("stock/locations/list", {}, cookie)
    expect((await list.json()) as Location[]).toMatchObject([
      { publicId, name: "Main depot", channelPriority: 0 },
    ])

    const ranked = await h.call("stock/locations/create", { name: "B", channelPriority: 3 }, cookie)
    const second = ((await ranked.json()) as { publicId: string }).publicId
    const all = (await (await h.call("stock/locations/list", {}, cookie)).json()) as Location[]
    expect(all.find((item) => item.publicId === second)).toMatchObject({ channelPriority: 3 })

    const same = await h.call("stock/locations/rename", { publicId, name: "Main depot" }, cookie)
    expect(await same.json()).toEqual({ ok: true, changed: false })
  })

  it("rejects a blank name and an unknown warehouse", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    const blank = await h.call("stock/locations/rename", { publicId: "loc_x", name: "   " }, cookie)
    expect(blank.status).toBe(400)
    const missing = await h.call(
      "stock/locations/rename",
      { publicId: "loc_missing", name: "Depot" },
      cookie,
    )
    expect(missing.status).toBe(404)
  })

  it("requires stock:write and writes an audit entry", async () => {
    const h = await harness()
    const ownerCookie = await setupAndLogin(h)
    await createAdminUser(h.sqlite.write, {
      publicId: "adm_location_reader",
      name: "Reader",
      email: "location-reader@example.com",
      password: "location-reader-123",
      role: { code: "location_reader", permissions: ["stock:read"], channelId: 1 },
      now: NOW,
    })
    const login = await h.call("auth/login", {
      email: "location-reader@example.com",
      password: "location-reader-123",
    })
    const stock = rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.stock
    expect((await stock.locations.list.$post({ json: {} })).status).toBe(200)
    expect(
      (await stock.locations.rename.$post({ json: { publicId: "loc_x", name: "Depot" } })).status,
    ).toBe(403)

    const owner = rpcTestClient(h.app, HOST, ownerCookie).admin.stock
    const created = await owner.locations.create.$post({ json: { name: "Depot" } })
    const { publicId } = (await created.json()) as { publicId: string }
    await owner.locations.rename.$post({ json: { publicId, name: "Renamed depot" } })
    const audit = h.sqlite.read
      .prepare(
        "SELECT action, entity_type, entity_public_id FROM audit_log WHERE entity_public_id = ?",
      )
      .all(publicId) as { action: string; entity_type: string; entity_public_id: string }[]
    expect(audit).toMatchObject([
      { action: "stock:write", entity_type: "stock_location", entity_public_id: publicId },
      { action: "stock:write", entity_type: "stock_location", entity_public_id: publicId },
    ])
  })
})
