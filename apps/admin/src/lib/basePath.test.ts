import { afterEach, describe, expect, it, vi } from "vitest"

async function loadStrip(base: string) {
  vi.resetModules()
  vi.stubEnv("BASE_URL", base)
  const mod = await import("./basePath")
  return mod.stripAdminBase
}

afterEach(() => vi.unstubAllEnvs())

describe("stripAdminBase", () => {
  it("strips the /admin base and keeps the query", async () => {
    const strip = await loadStrip("/admin/")
    expect(strip("/admin")).toBe("/")
    expect(strip("/admin?x=1")).toBe("/?x=1")
    expect(strip("/admin/orders")).toBe("/orders")
    expect(strip("/orders")).toBe("/orders")
  })

  it("leaves paths untouched when no base is configured", async () => {
    const strip = await loadStrip("/")
    expect(strip("/admin?x=1")).toBe("/admin?x=1")
  })
})
