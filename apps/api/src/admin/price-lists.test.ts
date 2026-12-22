import { createChannelRegistry, createDefaultChannel, loadChannels } from "@openmers/core"
import { createAdminUser, openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createApp } from "../app"
import { createNodePlatform } from "../platform/node"
import { openNodeSqlite } from "../platform/node/sqlite"

// Price list update/duplicate routes: real SQLite + HTTP, same pattern as `commerce.test.ts`.

const NOW = 1_700_000_000_000
const HOST = "shop.test"
const SECRET = "test-auth-secret-0123456789abcdef0123"
const OWNER = { name: "Sahip", email: "sahip@example.com", password: "dogru-parola-123" }

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function harness() {
  const file = openTestDb({ file: true })
  const sqlite = openNodeSqlite(file.path)
  const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
  closers.push(() => {
    platform.close()
    file.close()
  })
  await createDefaultChannel(platform, { publicId: "chn_main", code: "main", domain: HOST }, NOW)
  const channels = createChannelRegistry({
    load: () => loadChannels(platform),
    version: async () => 1,
  })
  const invalidate = vi.fn()
  const commerce = { get: async () => ({}) as never, priceLists: async () => [], invalidate }
  const app = createApp({ platform, channels, now: () => NOW, authSecret: SECRET, commerce })
  const call = (path: string, input: unknown, cookie?: string) =>
    app.request(`http://${HOST}/rpc/admin/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(input),
    })
  return { call, sqlite, invalidate }
}

type H = Awaited<ReturnType<typeof harness>>

const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith("om_a="))
    ?.split(";")[0] ?? ""

async function owner(h: H): Promise<string> {
  expect((await h.call("setup/create", OWNER)).status).toBe(200)
  const res = await h.call("auth/login", { email: OWNER.email, password: OWNER.password })
  expect(res.status).toBe(200)
  return cookieOf(res)
}

const json = (res: Response): Promise<unknown> => res.json()

describe("admin price list update and duplicate routes", () => {
  it("no session 401, no permission 403", async () => {
    const h = await harness()
    expect((await h.call("setup/create", OWNER)).status).toBe(200)
    expect(
      (await h.call("priceLists/update", { publicId: "pl_x", patch: { name: "x" } })).status,
    ).toBe(401)
    expect((await h.call("priceLists/duplicate", { publicId: "pl_x" })).status).toBe(401)
    await createAdminUser(h.sqlite.write, {
      publicId: "adm_pl_reader",
      name: "Reader",
      email: "pl-reader@example.com",
      password: "pl-reader-123",
      role: { code: "pl_reader", permissions: ["prices:read"], channelId: 1 },
      now: NOW,
    })
    const login = await h.call("auth/login", {
      email: "pl-reader@example.com",
      password: "pl-reader-123",
    })
    const cookie = cookieOf(login)
    expect((await h.call("priceLists/list", {}, cookie)).status).toBe(200)
    expect(
      (await h.call("priceLists/update", { publicId: "pl_x", patch: { name: "x" } }, cookie))
        .status,
    ).toBe(403)
    expect((await h.call("priceLists/duplicate", { publicId: "pl_x" }, cookie)).status).toBe(403)
  })

  it("updates and duplicates with 404/409 and invalidates commerce on writes", async () => {
    const h = await harness()
    const cookie = await owner(h)
    const created = await h.call(
      "priceLists/create",
      { name: "Sale", currency: "USD", type: "sale", includesTax: true },
      cookie,
    )
    expect(created.status).toBe(200)
    const sale = (await json(created)) as { publicId: string }
    const base = (await json(
      await h.call(
        "priceLists/create",
        { name: "Base", currency: "USD", type: "base", includesTax: true },
        cookie,
      ),
    )) as { publicId: string }
    h.invalidate.mockClear()

    const updated = await h.call(
      "priceLists/update",
      { publicId: sale.publicId, patch: { name: "Winter", priority: 2 } },
      cookie,
    )
    expect(updated.status).toBe(200)
    expect(await json(updated)).toEqual({ ok: true, publicId: sale.publicId })
    expect(h.invalidate).toHaveBeenCalledTimes(1)

    expect(
      (await h.call("priceLists/update", { publicId: "pl_missing", patch: { name: "x" } }, cookie))
        .status,
    ).toBe(404)

    const copy = await h.call("priceLists/duplicate", { publicId: sale.publicId }, cookie)
    expect(copy.status).toBe(200)
    const copyBody = (await json(copy)) as { publicId: string }
    expect(copyBody.publicId).toMatch(/^pl_/)
    expect(copyBody.publicId).not.toBe(sale.publicId)
    expect(h.invalidate).toHaveBeenCalledTimes(2)

    expect((await h.call("priceLists/duplicate", { publicId: base.publicId }, cookie)).status).toBe(
      409,
    )
    expect((await h.call("priceLists/duplicate", { publicId: "pl_missing" }, cookie)).status).toBe(
      404,
    )
    expect(h.invalidate).toHaveBeenCalledTimes(2)
  })
})
