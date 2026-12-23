import type { AnyRouter } from "@tanstack/react-router"
import { expect, it, vi } from "vitest"
import { preloadScreens } from "./preloadScreens"

it("loads the records first and goes on after a failed load", async () => {
  const loaded: string[] = []
  const loadRouteChunk = vi.fn(async (path: string) => {
    loaded.push(path)
    if (path === "/products/$productId") throw new Error("offline")
  })
  const routesByPath = new Proxy({}, { get: (_, path) => path })
  await preloadScreens({ routesByPath, loadRouteChunk } as unknown as AnyRouter)

  expect(loaded[0]).toBe("/products/$productId")
  expect(loaded).toContain("/orders")
  expect(loaded).toContain("/settings/store")
  expect(new Set(loaded).size).toBe(loaded.length)
})
