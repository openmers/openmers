import { createDefaultChannel, createFirstAdmin, loadChannels } from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createCommerceConfig } from "../commerce/config"
import { createNodePlatform } from "../platform/node"
import { openNodeSqlite } from "../platform/node/sqlite"
import { backgroundAdminContext } from "./background"
import { rpcInvoker } from "./index"

const NOW = 1_700_000_000_000

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("backgroundAdminContext", () => {
  it("loads an admin whose session version was bumped", async () => {
    const file = openTestDb({ file: true })
    const sqlite = openNodeSqlite(file.path)
    const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
    closers.push(() => {
      platform.close()
      file.close()
    })
    await createDefaultChannel(
      platform,
      { publicId: "chn_main", code: "main", domain: "x.test" },
      NOW,
    )
    const [channel] = await loadChannels(platform)
    if (!channel) throw new Error("no channel")
    await createFirstAdmin(
      platform,
      { name: "Owner", email: "o@example.com", passwordHash: "s:h" },
      NOW,
    )
    sqlite.write.prepare(`UPDATE "admin_users" SET "session_version" = 1`).run()

    const commerce = createCommerceConfig({ platform })
    const context = await backgroundAdminContext(platform, {
      adminUserId: 1,
      channelId: channel.id,
      now: NOW,
      commerce,
    })
    expect(context?.admin?.email).toBe("o@example.com")
    const config = await context?.commerce.get(NOW)
    expect(config?.payments.all()).toEqual([])
  })

  it("a background run's tool call through adminCtx does not throw", async () => {
    const file = openTestDb({ file: true })
    const sqlite = openNodeSqlite(file.path)
    const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
    closers.push(() => {
      platform.close()
      file.close()
    })
    await createDefaultChannel(
      platform,
      { publicId: "chn_main", code: "main", domain: "x.test" },
      NOW,
    )
    const [channel] = await loadChannels(platform)
    if (!channel) throw new Error("no channel")
    await createFirstAdmin(
      platform,
      { name: "Owner", email: "o@example.com", passwordHash: "s:h" },
      NOW,
    )
    const run = (text: string, ...args: unknown[]) =>
      Number(sqlite.write.prepare(text).run(...args).lastInsertRowid)
    const customer = run(
      `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
       VALUES ('cus_bg', 'bg@example.com', 'bg@example.com', 'checkout', ?, ?)`,
      NOW,
      NOW,
    )
    const method = run(
      `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
       VALUES ('pm_bg', 'pm_bg', 0, 'manual', ?, ?)`,
      NOW,
      NOW,
    )
    const reservation = run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
         status, expires_at, created_at, updated_at) VALUES ('rsv_bg', 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
      channel.id,
      method,
      NOW,
      NOW,
      NOW,
    )
    const order = run(
      `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
         subtotal_net, tax_total, total_gross, discount_total, shipping_total, payment_status, lang,
         placed_at, updated_at) VALUES ('ord_bg', 'B-1', ?, ?, ?, 'USD', 0, 0, 0, 0, 0, 'paid', 'en', ?, ?)`,
      channel.id,
      customer,
      reservation,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO returns (public_id, order_id, lines, state, kind, created_at, updated_at)
       VALUES ('ret_bg', ?, '[]', 'requested', 'other', ?, ?)`,
      order,
      NOW,
      NOW,
    )
    const commerce = createCommerceConfig({ platform })
    const context = await backgroundAdminContext(platform, {
      adminUserId: 1,
      channelId: channel.id,
      now: NOW,
      commerce,
    })
    if (!context) throw new Error("no context")
    const invoke = rpcInvoker(context)
    const result = await invoke(["admin", "returns", "get"], { id: "ret_bg" })
    expect(result).toMatchObject({ return: { id: "ret_bg", state: "requested" } })
  })
})
