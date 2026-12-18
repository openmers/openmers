import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const item = (overrides: Record<string, unknown> = {}) => ({
  publicId: "mem_1",
  kind: "fact",
  content: "We ship on Mondays.",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...overrides,
})

describe("AgentMemoryPage", () => {
  it("shows a loading skeleton while the list is pending", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agentMemory.list": () => new Promise(() => {}),
    })
    const { container } = renderApp("/settings/agent-memory?embedded=1")
    await waitFor(() => expect(container.querySelector(".animate-pulse")).not.toBeNull())
  })

  it("shows the error alert when the list fails", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agentMemory.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/settings/agent-memory?embedded=1")
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })

  it("shows empty placeholders for each group", async () => {
    mockApi({ "admin.me": me(["agent:use"]), "admin.agentMemory.list": () => ({ items: [] }) })
    renderApp("/settings/agent-memory?embedded=1")
    expect(await screen.findByText("No facts yet.")).toBeInTheDocument()
    expect(screen.getByText("No rules yet.")).toBeInTheDocument()
    expect(screen.getByText("No notes yet.")).toBeInTheDocument()
  })

  it("lists saved memory items", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agentMemory.list": () => ({
        items: [item(), item({ publicId: "mem_2", kind: "rule", content: "Never discount." })],
      }),
    })
    renderApp("/settings/agent-memory?embedded=1")
    expect(await screen.findByText("We ship on Mondays.")).toBeInTheDocument()
    expect(screen.getByText("Never discount.")).toBeInTheDocument()
  })

  it("shows the 500-character limit hint with a live counter linked to the field", async () => {
    mockApi({ "admin.me": me(["agent:use"]), "admin.agentMemory.list": () => ({ items: [] }) })
    const user = userEvent.setup()
    renderApp("/settings/agent-memory?embedded=1")
    const field = await screen.findByLabelText("Add fact")
    expect(field).toHaveAttribute("maxLength", "500")
    expect(field).toHaveAccessibleDescription("0/500 characters")
    await user.type(field, "Hello")
    expect(field).toHaveAccessibleDescription("5/500 characters")
  })
})
