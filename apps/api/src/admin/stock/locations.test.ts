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
      "stock/locations/update",
      { publicId, patch: { name: "  Main depot  " } },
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

    const same = await h.call(
      "stock/locations/update",
      { publicId, patch: { name: "Main depot" } },
      cookie,
    )
    expect(await same.json()).toEqual({ ok: true, changed: false })

    const patch = { addressLine1: "1 Main St", city: "Springfield", pickupEnabled: true }
    const moved = { ...patch, channelPriority: 5 }
    await h.call("stock/locations/update", { publicId, patch: moved }, cookie)
    const now = (await (await h.call("stock/locations/list", {}, cookie)).json()) as Location[]
    expect(now.find((item) => item.publicId === publicId)).toMatchObject({
      name: "Main depot",
      ...moved,
    })
    expect(now.find((item) => item.publicId === second)).toMatchObject({ channelPriority: 3 })
  })

  it("rejects a blank name and an unknown warehouse", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    const blank = await h.call(
      "stock/locations/update",
      { publicId: "loc_x", patch: { name: "   " } },
      cookie,
    )
    expect(blank.status).toBe(400)
    const missing = await h.call(
      "stock/locations/update",
      { publicId: "loc_missing", patch: { name: "Depot" } },
      cookie,
    )
    expect(missing.status).toBe(404)
  })

  it("deletes a warehouse once it is empty and not the last one", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    const add = async (name: string) =>
      ((await (await h.call("stock/locations/create", { name }, cookie)).json()) as Location)
        .publicId
    const remove = async (publicId: string) => {
      const res = await h.call("stock/locations/delete", { publicId }, cookie)
      return { status: res.status, message: ((await res.json()) as { message?: string }).message }
    }
    const names = async () =>
      ((await (await h.call("stock/locations/list", {}, cookie)).json()) as Location[]).map(
        (item) => item.name,
      )
    const run = (sql: string, ...args: unknown[]) => h.sqlite.write.prepare(sql).run(...args)
    const a = await add("A")
    expect(await remove(a)).toMatchObject({ status: 409, message: expect.stringMatching(/last/) })
    const b = await add("B")

    const tax = run(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('x', 'x', 0, 0)",
    ).lastInsertRowid
    const product = run(
      "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_d', 0, 0)",
    ).lastInsertRowid
    run(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
       VALUES ('var_d', ?, 'D', ?, 0, 0)`,
      product,
      tax,
    )
    run(
      `INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
       SELECT v.id, l.id, 2, 0, 0 FROM product_variants v, stock_locations l
       WHERE v.public_id = 'var_d' AND l.public_id = ?`,
      a,
    )
    expect(await remove(a)).toMatchObject({ status: 409, message: expect.stringMatching(/stock/) })
    run("UPDATE stock_levels SET on_hand = 0")
    expect((await remove(a)).status).toBe(200)
    expect(await names()).toEqual(["B"])
    expect((await remove(a)).status).toBe(404)
    expect((await remove(b)).status).toBe(409)

    const adjust = { variantPublicId: "var_d", locationPublicId: a, delta: 1 }
    expect((await h.call("stock/levels/adjust", adjust, cookie)).status).toBe(404)

    // a return that comes back to it later can still be seen and moved out
    run("UPDATE stock_levels SET on_hand = 1")
    const levels = async () =>
      (await (await h.call("stock/levels/get", { variantPublicId: "var_d" }, cookie)).json()) as {
        location: string
      }[]
    expect(await levels()).toMatchObject([{ location: a }])
    const move = {
      variantPublicId: "var_d",
      fromLocationPublicId: a,
      toLocationPublicId: b,
      quantity: 1,
    }
    expect((await h.call("stock/levels/transfer", move, cookie)).status).toBe(200)
    expect(await levels()).toMatchObject([{ location: b }])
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
      (
        await stock.locations.update.$post({
          json: { publicId: "loc_x", patch: { name: "Depot" } },
        })
      ).status,
    ).toBe(403)

    const owner = rpcTestClient(h.app, HOST, ownerCookie).admin.stock
    const created = await owner.locations.create.$post({ json: { name: "Depot" } })
    const { publicId } = (await created.json()) as { publicId: string }
    await owner.locations.update.$post({ json: { publicId, patch: { name: "Renamed depot" } } })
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
