import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, signedIn } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("what the shop learns for its automations", () => {
  it("takes the birthday only where the shop asks for it", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "b@example.com")
    const me = async () => (await c.call("shop/account/me")).json.customer
    const save = async (birthDate: string | null) => {
      const { version } = await me()
      return (await c.call("shop/account/updateProfile", { version, birthDate })).status
    }
    expect(await save("1990-05-17")).toBe(400)
    expect((await me()).birthDate).toBeUndefined()
    h.sqlite.write
      .prepare(
        `INSERT INTO field_definitions
           (public_id, entity, key, name, type, labels, rules, position, created_at, updated_at)
         VALUES ('fld_birth', 'customer', 'birth_date', 'Birth date', 'date', '{}', '{}', 0, 1, 1)`,
      )
      .run()
    expect((await me()).birthDate).toBeNull()
    expect(await save("2999-01-01")).toBe(400)
    expect(await save("1990-05-17")).toBe(200)
    expect((await me()).birthDate).toBe("1990-05-17")
    expect(await save(null)).toBe(200)
    expect((await me()).birthDate).toBeNull()
  })

  it("remembers the product a subscriber opened, never a guest's", async () => {
    const h = await commerceHarness(closers)
    h.sqlite.write
      .prepare(
        `INSERT INTO automations
           (public_id, channel_id, name, trigger, enabled_at, created_at, updated_at)
         VALUES ('aut_views', (SELECT min(id) FROM channels), 'Views', 'product_viewed', 1, 1, 1)`,
      )
      .run()
    const c = await signedIn(h, "v@example.com")
    await c.call("shop/account/consent/set", { marketingEmail: true })
    const visit = {
      path: "/x",
      step: "product",
      source: "",
      agent: "Firefox",
      country: null,
      item: h.variant,
    }
    const views = () => h.one<number>("SELECT count(*) FROM customer_product_views")
    expect((await h.client().call("shop/visits/record", visit)).status).toBe(200)
    expect(views()).toBe(0)
    expect((await c.call("shop/visits/record", visit)).status).toBe(200)
    expect(views()).toBe(1)
  })
})
