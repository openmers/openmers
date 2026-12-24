import type { QueryClient } from "@tanstack/react-query"
import { redirect } from "@tanstack/react-router"
import { isLocale } from "../paraglide/runtime.js"
import { rpc } from "./api"
import { apiErrorCode } from "./apiError"
import { showPanelIn } from "./languages"

/** `admin.me`: who is signed in and their permissions in the active channel. */
export const meQuery = () => ({ ...rpc.admin.me.queryOptions(), retry: false, staleTime: 60_000 })

export type Session = Awaited<ReturnType<typeof loadSession>>

/**
 * Router guard helper: the cached session, or `null` when signed out. Before first-run setup the API
 * answers `SETUP_REQUIRED`; that sends the user to `/setup`. Other errors reach the error boundary.
 */
export async function loadSession(queryClient: QueryClient) {
  try {
    const session = await queryClient.ensureQueryData(meQuery())
    // The account's language wins over the one this browser started with.
    const lang = session.admin.lang
    if (isLocale(lang)) showPanelIn(lang)
    return session
  } catch (error) {
    const code = apiErrorCode(error)
    if (code === "UNAUTHENTICATED") return null
    if (code === "SETUP_REQUIRED") throw redirect({ to: "/setup" })
    throw error
  }
}

/** Route guard: the session, or a redirect to login that returns to `href` afterwards. */
export async function requireSession(queryClient: QueryClient, href: string) {
  const session = await loadSession(queryClient)
  if (!session) throw redirect({ to: "/login", search: { redirect: href } })
  return session
}

/** Only same-app paths are followed after login (no open redirect). */
export function safeRedirect(target: string | undefined): string {
  return isSafeRedirect(target) ? target : "/"
}

// Browsers read `\` as `/` and drop tabs/newlines, so `/\evil` or `/\t/evil` would become `//evil`.
export function isSafeRedirect(target: unknown): target is string {
  return (
    typeof target === "string" &&
    target.startsWith("/") &&
    !target.startsWith("//") &&
    !target.includes("\\") &&
    ![...target].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)
  )
}
