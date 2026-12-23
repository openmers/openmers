import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
import { KeyRequestCard } from "./KeyRequestCard"

afterEach(() => vi.unstubAllGlobals())

it("sends the key to the server only, then lets the call go on", async () => {
  const { callsTo } = mockApi({
    "admin.serviceKeys.list": () => ({ items: [] }),
    "admin.serviceKeys.save": () => ({ name: "RELOOP_KEY", hosts: [], ending: "", updatedAt: 1 }),
  })
  const onSaved = vi.fn()
  const input = { name: "RELOOP_KEY", hosts: ["api.reloop.sh"], reason: "To send mail" }
  const call = { callId: "c1", name: "serviceKeys_request", status: "pending_approval" }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <KeyRequestCard
        call={{ ...call, input: JSON.stringify(input), parsedInput: input }}
        onSaved={onSaved}
        onRefuse={vi.fn()}
      />
    </QueryClientProvider>,
  )
  expect(screen.getByText(/only ever sent to api\.reloop\.sh/)).toBeInTheDocument()
  const field = screen.getByLabelText("RELOOP_KEY")
  expect(field).toHaveAttribute("type", "password")
  await userEvent.type(field, "secret-1")
  await userEvent.click(screen.getByRole("button", { name: "Save key" }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("c1"))
  expect(callsTo("admin.serviceKeys.save")[0]?.input).toEqual({
    name: "RELOOP_KEY",
    hosts: ["api.reloop.sh"],
    value: "secret-1",
  })
  expect(field).toHaveValue("")
})
