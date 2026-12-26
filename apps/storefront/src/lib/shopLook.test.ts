// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { shopLook, watchShopLook } from "./shopLook"

const page = document.documentElement
afterEach(() => {
  page.removeAttribute("style")
  page.removeAttribute("class")
  vi.unstubAllGlobals()
})

it("reads the tokens the theme sets, and dark mode", () => {
  page.style.setProperty("--primary", "#aa0000")
  page.style.setProperty("--radius", "0")
  page.style.setProperty("--secret", "1")
  expect(shopLook()).toEqual({ vars: { "--primary": "#aa0000", "--radius": "0" }, dark: false })
  page.className = "dark"
  expect(shopLook().dark).toBe(true)
})

it("tells of a change once, until it is stopped", async () => {
  vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }))
  const changed = vi.fn()
  const stop = watchShopLook(changed)
  page.className = "dark"
  await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
  page.title = "same look"
  stop()
  page.className = ""
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(changed).toHaveBeenCalledTimes(1)
})
