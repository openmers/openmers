// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { livePreview } from "./livePreview"

const answer = (html: string, status = 200) => new Response(html, { status })
const load = vi.fn()
const part = (text: string) => `<section data-offer="off_1">${text}</section>`

beforeEach(() => {
  history.replaceState(null, "", "/?om_pick=1&om_offer=off_1&om_at=1")
  document.body.innerHTML = `<div data-offer-slot="/offer-part" data-product="mug">${part("Old")}</div>`
})
afterEach(() => {
  vi.unstubAllGlobals()
  load.mockReset()
})
const text = () => document.querySelector("[data-offer]")?.textContent

it("draws the sales tool again in its place, and the last change wins", async () => {
  let first: (html: Response) => void = () => {}
  const ask = vi
    .fn()
    .mockReturnValueOnce(new Promise((resolve) => (first = resolve)))
    .mockResolvedValueOnce(answer(part("Second")))
  vi.stubGlobal("fetch", ask)
  const show = livePreview(window, "off_1", load)
  show({ config: {}, at: 1 })
  show({ config: { mode: "set" }, at: 1 })
  await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1))
  const { pathname, searchParams } = new URL(ask.mock.calls[0]?.[0])
  expect(pathname).toBe("/offer-part")
  expect(searchParams.get("om_product")).toBe("mug")
  expect(searchParams.get("om_config")).toBe('{"mode":"set"}')
  show({ config: { mode: "mix" }, at: 1 })
  await vi.waitFor(() => expect(text()).toBe("Second"))
  first(answer(part("First")))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(text()).toBe("Second")
  expect(load).not.toHaveBeenCalled()
})

it("asks for the whole page when the tool does not fit this one", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer("", 409)))
  livePreview(window, "off_1", load)({ config: { products: ["prd_2"] }, at: 1 })
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1))
  expect(text()).toBe("Old")
})

it("has a choice ready before it is made", async () => {
  const ask = vi.fn().mockImplementation(async () => answer(part("Set")))
  vi.stubGlobal("fetch", ask)
  const show = livePreview(window, "off_1", load)
  show({ config: {}, at: 1, ahead: [{ mode: "set" }] })
  expect(ask).toHaveBeenCalledTimes(1)
  expect(text()).toBe("Old")
  show({ config: { mode: "set" }, at: 1, ahead: [] })
  await vi.waitFor(() => expect(text()).toBe("Set"))
  expect(ask).toHaveBeenCalledTimes(1)
})
