import { expect, it, vi } from "vitest"
import { loadShell } from "./shell"

const loadMenus = vi.hoisted(() => vi.fn(async () => ({ main: [], footer: [] })))
vi.mock("./menus", () => ({ loadMenus }))
vi.mock("./legalPages", () => ({ loadLegalPages: async () => [] }))

vi.mock("./offers/loadOffers", () => ({ loadOffers: async () => [] }))

it("loads the frame once per request and language", async () => {
  const request = new Request("https://shop.test/")
  await Promise.all([loadShell(request, "en", "en"), loadShell(request, "en", "en")])
  expect(loadMenus).toHaveBeenCalledTimes(1)
  await loadShell(request, "tr", "en")
  await loadShell(new Request("https://shop.test/"), "tr", "en")
  expect(loadMenus).toHaveBeenCalledTimes(3)
})
