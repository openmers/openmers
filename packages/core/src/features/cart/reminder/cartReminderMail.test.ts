import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../../platform"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createCartReminderHandler } from "../../notify/handlers/cartReminder"
import { cartFixtures as fixtures, lastEvent, NOW } from "./__testing__/cartFixtures"
import { remindCart } from "./remindCart"

const remind = (platform: Platform, channelId: number) =>
  remindCart(
    { platform, channelId, now: NOW, requestId: "req_1" },
    { cartPublicId: "cart_2", actor: { type: "system" } },
  )

describeOnTargets("the reminder mail of a cart", (getDb) => {
  it("the handler writes one escaped e-mail with the cart link, idempotently", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.cart(f.customer())
    await remind(p, f.channel)
    const job = lastEvent(db)
    await createCartReminderHandler({})(job, { platform: p, now: NOW })
    await createCartReminderHandler({})(job, { platform: p, now: NOW })
    const payload = JSON.parse(
      f.one("SELECT payload FROM outbox WHERE kind = 'notify'") as string,
    ) as { type: string; lang: string; data: { lines: unknown[]; url: string } }
    expect(f.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(1)
    expect(payload.type).toBe("cart_reminder")
    expect(payload.lang).toBe("en")
    expect(payload.data.lines).toEqual([{ name: "<b>Mug</b>", quantity: 2 }])
    expect(payload.data.url).toBe("https://shop.example.com/cart")
  })

  it("the handler sends nothing once consent is withdrawn", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.cart(f.customer())
    await remind(p, f.channel)
    f.run("UPDATE customer_consent_state SET status = 'withdrawn'")
    await createCartReminderHandler({})(lastEvent(db), { platform: p, now: NOW })
    expect(f.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(0)
  })
})
