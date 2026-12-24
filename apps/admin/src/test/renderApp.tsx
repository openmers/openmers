import { createMemoryHistory } from "@tanstack/react-router"
import { render } from "@testing-library/react"
import { App } from "../App"
import { freshFor } from "../lib/firstReads"
import { createAppRouter, createQueryClient } from "../router"

/** Renders the real router tree at `path` with a fresh query cache (no retries in tests). */
export function renderApp(path: string) {
  const queryClient = createQueryClient({ queries: { retry: false, staleTime: freshFor } })
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }))
  return { router, ...render(<App queryClient={queryClient} router={router} />) }
}
