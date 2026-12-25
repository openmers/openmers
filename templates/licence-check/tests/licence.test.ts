import { openShop } from "@openmers/app/testing"
import { expect, it } from "vitest"

/** A shop whose register knows one licence, `TR-42`. */
async function withRegister(until: string) {
  const shop = await openShop()
  await shop.service("register.example.com", ({ url, headers }) => {
    expect(headers.authorization).toBe("Bearer fake-REGISTER_KEY")
    return url.endsWith("/TR-42") ? { body: { holder: "Ada", until } } : { status: 404 }
  })
  return shop
}

it("lets only a known licence through", async () => {
  const shop = await withRegister("2099-01-01")
  const buyer = shop.visitor()
  await expect(buyer.order({ fields: { licence: "TR-1" } })).rejects.toThrow("was not found")
  const order = await buyer.order({ fields: { licence: "TR-42" } })
  expect(await shop.admin("list")).toMatchObject([{ key: order.id, data: { holder: "Ada" } }])
})

it("stops orders while the register is away", async () => {
  const shop = await openShop()
  await shop.service("register.example.com", () => ({ status: 503 }))
  await expect(shop.visitor().order({ fields: { licence: "TR-42" } })).rejects.toThrow()
})

it("reminds a buyer once", async () => {
  const shop = await withRegister(new Date().toISOString().slice(0, 10))
  const buyer = await shop.customer("ada@example.com")
  await buyer.order({ fields: { licence: "TR-42" } })
  await shop.unattended("remind")
  await shop.unattended("remind")
  expect(shop.mails()).toMatchObject([{ to: "ada@example.com", subject: "Your licence ends soon" }])
})
