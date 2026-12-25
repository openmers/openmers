import { openShop } from "@openmers/app/testing"
import { expect, it } from "vitest"

it("shows visitors what the staff wrote", async () => {
  const shop = await openShop()
  const visitor = shop.visitor()
  expect(await visitor.run("read")).toBe("")

  await shop.admin("save", "  Order before 2 pm and it ships today. ")
  expect(await visitor.run("read")).toBe("Order before 2 pm and it ships today.")
})

it("refuses a text that is too long", async () => {
  const shop = await openShop()
  await expect(shop.admin("save", "x".repeat(201))).rejects.toThrow("at most 200")
})

it("lets only the staff change it", async () => {
  const shop = await openShop()
  await expect(shop.visitor().run("save", "Free delivery!")).rejects.toThrow("cannot run save")
})
