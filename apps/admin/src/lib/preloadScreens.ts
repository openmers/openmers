import type { AnyRouter } from "@tanstack/react-router"
import { navItems } from "./nav"

const records = ["/orders/$orderId", "/customers/$customerId", "/products/$productId"]

/**
 * Loads the code of the menu's screens one by one while the browser is idle, so following a link only
 * waits for data. Skipped for visitors who asked their browser to save data.
 */
export async function preloadScreens(router: AnyRouter) {
  const { connection } = navigator as { connection?: { saveData?: boolean } }
  if (connection?.saveData) return
  const paths = navItems.flatMap((item) => [item.to, ...(item.children ?? []).map(({ to }) => to)])
  for (const path of [...paths, ...records]) {
    const route = router.routesByPath[path] ?? router.routesByPath[`${path}/`]
    if (!route) continue
    await idle()
    // A failed load is tried again when the screen is opened.
    await Promise.resolve(router.loadRouteChunk(route)).catch(() => {})
  }
}

const idle = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve())
    else setTimeout(resolve, 200)
  })
