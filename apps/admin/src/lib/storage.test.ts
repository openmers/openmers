import { afterEach, expect, it, vi } from "vitest"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it("opens the admin where the browser blocks storage, and keeps the choice for the visit", async () => {
  const blocked = () => {
    throw new DOMException("denied", "SecurityError")
  }
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked })
  vi.resetModules()
  const { $channel, channelHeaders } = await import("./channel")
  const { getAdminMode, setAdminMode } = await import("./adminMode")
  expect(getAdminMode()).toBe("plain")
  expect(() => setAdminMode("agent")).not.toThrow()
  $channel.set("eu")
  expect(channelHeaders()).toEqual({ "x-openmers-channel": "eu" })
})
