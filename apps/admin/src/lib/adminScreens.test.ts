import { ADMIN_SCREENS, isAdminScreen } from "@openmers/contract/adminScreens"
import { expect, it } from "vitest"
import routes from "../routeTree.gen.ts?raw"

/** Before signing in, the chat itself, and pages whose sections are listed one by one. */
const LEFT_OUT = new Set([
  "",
  "/forgot-password",
  "/invite",
  "/login",
  "/reset-password",
  "/setup",
  "/s/$sessionId",
  "/settings/store/$section",
  "/settings/theme/$section",
])
const list = routes.slice(routes.indexOf("  fullPaths:"), routes.indexOf("  fileRoutesByTo:"))
const paths = new Set(
  [...list.matchAll(/\| '([^']+)'/g)].map(([, path = ""]) => path.replace(/\/$/, "")),
)

it("knows every screen of the admin, and none that does not exist", () => {
  expect(paths.size).toBeGreaterThan(100)
  const missing = [...paths].filter(
    (path) => !LEFT_OUT.has(path) && !Object.hasOwn(ADMIN_SCREENS, path),
  )
  expect(missing).toEqual([])
  const gone = Object.keys(ADMIN_SCREENS).filter(
    (path) => !paths.has(path) && !paths.has(path.replace(/[^/]+$/, "$section")),
  )
  expect(gone).toEqual([])
})

it("tells a screen from an address that leads nowhere", () => {
  for (const path of ["/settings/tax", "/products/prd_1?tab=a", "/settings/store/logo/", "/home"]) {
    expect(isAdminScreen(path)).toBe(true)
  }
  for (const path of [
    "/settings/taxes",
    "/products/$productId",
    "//evil.example",
    "/login",
    "/",
    "home",
  ]) {
    expect(isAdminScreen(path)).toBe(false)
  }
})
