import type { AnyRouter } from "@tanstack/react-router"
import { navItems } from "./nav"

/** Opened most, and from a list that is already on screen. */
const records = ["/products/$productId", "/orders/$orderId", "/customers/$customerId"]
const AT_ONCE = 4

/**
 * Loads the code of the menu's screens, a few at a time, while the browser is idle, so following a link only
 * waits for data. Skipped for visitors who asked their browser to save data.
 */
export async function preloadScreens(router: AnyRouter) {
  const { connection } = navigator as { connection?: { saveData?: boolean } }
  if (connection?.saveData) return
  const paths = navItems.flatMap((item) => [item.to, ...(item.children ?? []).map(({ to }) => to)])
  const waiting = [...records, ...paths]
  const next = async (): Promise<void> => {
    const path = waiting.shift()
    if (!path) return
    const route = router.routesByPath[path] ?? router.routesByPath[`${path}/`]
    await idle()
    // A failed load is tried again when the screen is opened.
    if (route) await Promise.resolve(router.loadRouteChunk(route)).catch(() => {})
    return next()
  }
  await Promise.all(Array.from({ length: AT_ONCE }, next))
}

const idle = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve())
    else setTimeout(resolve, 200)
  })
