import { PromptHost, Toaster, UiDirection } from "@openmers/ui"
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { useEffect } from "react"
import { $channel } from "./lib/channel"
import type { createAppRouter } from "./router"

export function App({
  queryClient,
  router,
}: {
  queryClient: QueryClient
  router: ReturnType<typeof createAppRouter>
}) {
  // Every answer belongs to a channel, whoever changes it.
  useEffect(() => $channel.listen(() => void queryClient.invalidateQueries()), [queryClient])
  return (
    <QueryClientProvider client={queryClient}>
      <UiDirection>
        <RouterProvider router={router} />
        <Toaster offset={80} />
        <PromptHost />
      </UiDirection>
    </QueryClientProvider>
  )
}
