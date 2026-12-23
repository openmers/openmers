import { QueryClient } from "@tanstack/react-query"
import { createRouter, type RouterHistory } from "@tanstack/react-router"
import { RpcError } from "./lib/api"
import { ADMIN_BASE } from "./lib/basePath"
import { freshFor } from "./lib/firstReads"
import { routeTree } from "./routeTree.gen"

export function createQueryClient() {
  // Admin data is never cached for long (correctness first); one retry hides transient blips.
  // A refusal (4xx) stays one, so its message does not wait for a second answer.
  const retry = (failures: number, error: Error) =>
    failures < 1 && !(error instanceof RpcError && (error.status ?? 500) < 500)
  return new QueryClient({ defaultOptions: { queries: { retry, staleTime: freshFor } } })
}

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    // Follows Vite `base` ("/admin/" in the self-host build, "/" under Vitest).
    basepath: ADMIN_BASE || "/",
    context: { queryClient },
    history,
    defaultPreload: "intent",
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
