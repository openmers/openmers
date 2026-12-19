import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { useFacetValueOptions } from "./facetValueOptions"

afterEach(() => vi.unstubAllGlobals())

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const facet = {
  code: "color",
  private: false,
  translations: [{ lang: "en", name: "Color" }],
  channelIds: ["chn_a", "chn_b"],
  createdAt: 0,
  updatedAt: 0,
  values: [
    {
      code: "red",
      translations: [{ lang: "en", name: "Red" }],
      channelIds: ["chn_a"],
      createdAt: 0,
      updatedAt: 0,
    },
    {
      code: "blue",
      translations: [{ lang: "en", name: "Blue" }],
      channelIds: ["chn_b"],
      createdAt: 0,
      updatedAt: 0,
    },
  ],
}

describe("useFacetValueOptions", () => {
  it("lists no values until the active channel resolves", async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const api = mockApi({
      "admin.me": me(["products:read", "channels:read"]),
      "admin.facets.list": () => ({
        items: [{ code: "color", private: false, createdAt: 0, updatedAt: 0 }],
        nextCursor: null,
      }),
      "admin.facets.get": () => facet,
      "admin.channels.list": async () => {
        await gate
        return [
          {
            id: "chn_b",
            code: "b",
            defaultCurrency: "USD",
            defaultLang: "en",
            isDefault: true,
          },
        ]
      },
    })
    const { result } = renderHook(() => useFacetValueOptions(), { wrapper })

    await waitFor(() => expect(api.callsTo("admin.facets.get")).toHaveLength(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(result.current.groups).toEqual([])
    expect(result.current.isLoading).toBe(true)

    release()
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
      expect(result.current.groups.map((group) => group.values.map((value) => value.code))).toEqual(
        [["blue"]],
      )
    })
  })
})
