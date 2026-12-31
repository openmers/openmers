import { screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("AgentUsagePage", () => {
  it("shows a loading skeleton while usage is pending", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.agent.usage.get": () => new Promise(() => {}),
    })
    const { container } = renderApp("/settings/agent-usage?embedded=1")
    await waitFor(() => expect(container.querySelector(".animate-shimmer")).not.toBeNull())
  })

  it("shows the error alert when usage fails", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.agent.usage.get": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/settings/agent-usage?embedded=1")
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })

  it("shows an empty usage state with no limit set", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.agent.usage.get": () => ({ used: 0, limit: 0 }),
    })
    renderApp("/settings/agent-usage?embedded=1")
    expect(await screen.findByText("0 tokens used today (unlimited)")).toBeInTheDocument()
    expect(screen.getByText("No daily limit is set.")).toBeInTheDocument()
  })

  it("shows used, limit and remaining tokens", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.agent.usage.get": () => ({ used: 2500, limit: 10000 }),
    })
    renderApp("/settings/agent-usage?embedded=1")
    expect(await screen.findByText(/2,500 of 10,000 tokens used today/)).toBeInTheDocument()
    expect(screen.getByText(/7,500 tokens remaining/)).toBeInTheDocument()
  })
})
