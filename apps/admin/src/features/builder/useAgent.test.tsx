import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { rpc } from "../../lib/api"
import { mockApi } from "../../test/http"
import { useAgent } from "./useAgent"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it("does not carry the text being written into another session", async () => {
  mockApi({
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.list": () => ({ items: [] }),
    "admin.agent.sessions.get": (input: unknown) => {
      const { id } = input as { id: string }
      return {
        session: { id, status: id === "ags_1" ? "running" : "idle" },
        messages: [],
        toolCalls: [],
      }
    },
  })
  vi.spyOn(rpc.admin.agent, "events").mockImplementation(async function* (_id, signal) {
    yield { type: "text", delta: "Writing" }
    await new Promise((resolve) => signal?.addEventListener("abort", resolve))
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result, rerender } = renderHook(({ id }) => useAgent(id), {
    wrapper,
    initialProps: { id: "ags_1" },
  })
  await waitFor(() => expect(result.current.live.text).toBe("Writing"))
  rerender({ id: "ags_2" })
  await waitFor(() => expect(result.current.transcript.data?.session.id).toBe("ags_2"))
  expect(result.current.live.text).toBe("")
})
