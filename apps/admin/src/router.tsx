import { SkeletonPage } from "@openmers/ui"
import { type DefaultOptions, MutationCache, QueryClient } from "@tanstack/react-query"
import { createRouter, type RouterHistory } from "@tanstack/react-router"
import { RpcError } from "./lib/api"
import { ADMIN_BASE } from "./lib/basePath"
import { freshFor } from "./lib/firstReads"
import { routeTree } from "./routeTree.gen"

// Admin data is never cached for long (correctness first); one retry hides transient blips.
// A refusal (4xx) stays one, so its message does not wait for a second answer.
const adminDefaults: DefaultOptions = {
  queries: {
    retry: (failures, error) =>
      failures < 1 && !(error instanceof RpcError && (error.status ?? 500) < 500),
    staleTime: freshFor,
  },
}

/**
 * Everything on screen is read again after any save: one setting often changes what another part of
 * the screen shows (turning reviews on opens the review list). Runs after the save's own
 * `onSuccess`, and leaves reads it already started alone.
 */
export function createQueryClient(defaultOptions: DefaultOptions = adminDefaults) {
  const queryClient: QueryClient = new QueryClient({
    defaultOptions,
    mutationCache: new MutationCache({
      onSettled: (_data, error) => {
        if (!error) void queryClient.invalidateQueries({}, { cancelRefetch: false })
      },
    }),
  })
  return queryClient
}
export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    // Follows Vite `base` ("/admin/" in the self-host build, "/" under Vitest).
    basepath: ADMIN_BASE || "/",
    context: { queryClient },
    history,
    defaultPreload: "intent",
    defaultPendingComponent: SkeletonPage,
    defaultPendingMs: 150,
    defaultPendingMinMs: 200,
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
