import { toast } from "@openmers/ui"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useCsvExport } from "./useCsvExport"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  toast.dismiss()
})

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

function renderExport() {
  return renderHook(() => useCsvExport(), { wrapper })
}

function stubDownloadEnv() {
  const createObjectURL = vi.fn((_blob: Blob) => "blob:test")
  const revokeObjectURL = vi.fn()
  Object.assign(URL, { createObjectURL, revokeObjectURL })
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  return { createObjectURL, click }
}

describe("useCsvExport", () => {
  it("downloads the CSV through the download route and saves it via a temporary anchor", async () => {
    const { createObjectURL, click } = stubDownloadEnv()
    const success = vi.spyOn(toast, "success")
    const fetchMock = vi.fn(
      async () =>
        new Response("sku,name\nSKU-1,Mug", {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="products-2026-12-17.csv"',
          },
        }),
    )
    vi.stubGlobal("fetch", fetchMock)
    const { result } = renderExport()

    await act(async () => {
      expect(await result.current.mutateAsync({ kind: "products" })).toBe("downloaded")
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(url)).toContain("/admin/reports/export/download?kind=products")
    expect(init.credentials).toBe("include")
    expect(createObjectURL).toHaveBeenCalled()
    const blob = createObjectURL.mock.calls[0]![0]!
    expect(blob.type).toMatch(/^text\/csv/)
    expect(blob.size).toBeGreaterThan(0)
    expect(click).toHaveBeenCalled()
    expect(success).toHaveBeenCalledWith("Export downloaded")
  })

  it("falls back to the queued export on 413", async () => {
    const success = vi.spyOn(toast, "success")
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/export/download")) {
        return new Response(JSON.stringify({ code: "EXPORT_TOO_LARGE", message: "too large" }), {
          status: 413,
          headers: { "content-type": "application/json" },
        })
      }
      expect(init?.method).toBe("POST")
      return new Response(JSON.stringify({ queued: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    })
    vi.stubGlobal("fetch", fetchMock)
    const { result } = renderExport()

    await act(async () => {
      expect(await result.current.mutateAsync({ kind: "products" })).toBe("queued")
    })

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")
    if (!post) throw new Error("expected a queued export call")
    expect(post[0]).toMatch(/\/admin\/reports\/export$/)
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ kind: "products" })
    expect(success).toHaveBeenCalledWith("Export queued, the link arrives by e-mail")
  })

  it("toasts the API message when the download fails", async () => {
    const failure = vi.spyOn(toast, "error")
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: "FORBIDDEN", message: "missing permission" }), {
            status: 403,
            headers: { "content-type": "application/json" },
          }),
      ),
    )
    const { result } = renderExport()

    await act(async () => {
      await expect(result.current.mutateAsync({ kind: "products" })).rejects.toThrow()
    })

    expect(failure).toHaveBeenCalledWith("missing permission")
  })
})
