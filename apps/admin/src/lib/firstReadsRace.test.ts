import { afterEach, expect, it, vi } from "vitest"
import { createQueryClient } from "../router"
import { me, mockApi } from "../test/http"
import { freshFor, startFirstReads } from "./firstReads"

afterEach(() => vi.unstubAllGlobals())

it("counts an answer as fresh from the moment it is there", async () => {
  mockApi({ "admin.backInStock.subscriptions.demand": () => ({ items: [], nextCursor: null }) })
  const queryClient = createQueryClient()
  const cache = queryClient.getQueryCache()
  const fresh: number[] = []
  cache.subscribe(({ type, query }) => {
    if (type === "updated" && query.state.data !== undefined) fresh.push(freshFor(query))
  })
  const permissions = ["settings:read", "stock:read"]
  const session = { ...(me(permissions)() as object), permissions, globalPermissions: permissions }
  startFirstReads(queryClient, session as never, {
    pathname: "/settings/back-in-stock",
    search: {},
  })
  await vi.waitFor(() => expect(fresh.length).toBeGreaterThan(0))
  expect(new Set(fresh)).toEqual(new Set([5_000]))
})
