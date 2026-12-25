import { openShop } from "@openmers/app/testing"
import { expect, it } from "vitest"

const lines = [
  { variant: "var_a", quantity: 2 },
  { variant: "var_b", quantity: 1 },
]

it("makes one link per cart and counts what came of it", async () => {
  const shop = await openShop()
  const [jane, eve] = [shop.visitor(), shop.visitor()]
  const { code } = await jane.run<{ code: string }>("share", { lines })
  expect(code).toMatch(/^[\w-]{12}$/)
  expect(await jane.run("share", { lines: lines.toReversed() })).toEqual({ code })

  expect(await eve.run("opened", { query: { c: code } })).toEqual(lines)
  expect(await eve.run("opened", { query: { c: "x".repeat(12) } })).toBeNull()
  await Promise.all([eve.run("taken", { code }), jane.run("taken", { code })])
  expect(await shop.admin("links")).toMatchObject({
    totals: { links: 1, opened: 1, taken: 2 },
    newest: [{ code, items: 2, pieces: 3 }],
  })
})

it.each([
  ["nothing", null],
  ["an empty cart", []],
  ["a name that is none", [{ variant: "<b>", quantity: 1 }]],
  ["less than one", [{ variant: "var_a", quantity: -1 }]],
])("refuses %s", async (_, sent) => {
  const shop = await openShop()
  await expect(shop.visitor().run("share", { lines: sent })).rejects.toThrow()
})

it("shows its numbers to the staff only", async () => {
  const shop = await openShop()
  await expect(shop.visitor().run("links")).rejects.toThrow("cannot run links")
})

it("keeps how the button looks", async () => {
  const shop = await openShop()
  const look = { text: "Send", style: "outline", color: "#25d366" }
  await shop.admin("save", look)
  expect(await shop.visitor().run("look")).toEqual(look)
  await expect(shop.admin("save", { ...look, color: "red" })).rejects.toThrow("Unknown color")
})
