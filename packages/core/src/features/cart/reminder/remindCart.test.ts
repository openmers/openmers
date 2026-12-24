import { describeOnTargets } from "@openmers/test-utils"
import { type SQL, sql } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { cartFixtures, HOUR, NOW } from "./__testing__/cartFixtures"
import { listAbandonedCarts } from "./abandoned"
import { remindAbandonedCarts } from "./remindAbandonedCarts"
import { remindCart } from "./remindCart"

describeOnTargets("remindCart", (getDb) => {
  it("staff can remind one cart, at most once a day and only with consent", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = cartFixtures(db)
    const c = f.cart(f.customer())
    const refused = f.cart(f.customer({ consent: false }))
    const id = (cart: number) => f.one("SELECT public_id FROM carts WHERE id = ?", cart) as string
    const remind = (cart: number, now = NOW, scoped?: SQL) =>
      remindCart(
        { platform: p, channelId: f.channel, now, requestId: "req_1" },
        { cartPublicId: id(cart), actor: { type: "system" }, scoped },
      )

    await expect(remind(c, NOW, sql`1 = 0`)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(remind(c, NOW - 24 * HOUR)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(remind(refused)).rejects.toMatchObject({ code: "CART_CHANGED" })
    expect(f.events()).toBe(0)

    const listed = async () => {
      const { items } = await listAbandonedCarts(p, { channelId: f.channel, now: NOW })
      return items.filter((item) => item.canRemind).map((item) => item.cartId)
    }
    expect(await listed()).toEqual([id(c)])
    await remind(c)
    expect(await listed()).toEqual([])
    await expect(remind(c, NOW + HOUR)).rejects.toMatchObject({ code: "CART_CHANGED" })
    expect(f.events()).toBe(1)
    expect(f.one("SELECT count(*) FROM audit_log WHERE entity_type = 'cart'")).toBe(1)

    // the automatic reminder leaves it alone, staff may write again a day later
    f.enable()
    expect(await remindAbandonedCarts(p, { now: NOW + 25 * HOUR })).toBe(0)
    await remind(c, NOW + 25 * HOUR)
    expect(f.events()).toBe(2)
  })
})
