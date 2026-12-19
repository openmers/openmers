import { createFileRoute } from "@tanstack/react-router"
import { LoginForm } from "../features/auth/LoginForm"
import { isSafeRedirect } from "../lib/session"

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    isSafeRedirect(search.redirect) ? { redirect: search.redirect } : {},
  component: function LoginRoute() {
    return <LoginForm redirect={Route.useSearch().redirect} />
  },
})
