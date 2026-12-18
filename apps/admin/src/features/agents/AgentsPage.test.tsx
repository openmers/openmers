import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const template = {
  key: "weekly_sales_summary",
  name: "Weekly Sales Summary",
  category: "Reports",
  description: "Posts a weekly sales summary.",
  triggerKind: "schedule",
  cron: "0 8 * * 1",
  event: null,
  instructions: "Summarize weekly sales.",
  allowedTools: ["reports_overview"],
}

const agent = {
  publicId: "agt_0000000001",
  name: "Weekly digest",
  category: "Reports",
  source: "template",
  templateKey: "weekly_sales_summary",
  triggerKind: "schedule",
  cron: "0 8 * * 1",
  event: null,
  instructions: "Summarize weekly sales.",
  allowedTools: ["reports_overview"],
  enabled: true,
  createdAt: 1,
  updatedAt: 1,
}

describe("Agents page", () => {
  it("lists agents, toggles enabled, and adds a template agent", async () => {
    const api = mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agents.templates": () => ({ items: [template] }),
      "admin.agents.list": () => ({ items: [agent] }),
      "admin.agents.update": (input: unknown) => ({
        ...agent,
        ...(input as { enabled?: boolean; name?: string }),
      }),
      "admin.agents.create": () => ({ ...agent, publicId: "agt_0000000002" }),
      "admin.agents.runs.list": () => ({ items: [] }),
      "admin.agents.run": () => ({
        publicId: "agr_0000000001",
        trigger: "manual",
        periodKey: null,
        status: "done",
        sessionId: null,
        summary: "done",
        startedAt: 1,
        finishedAt: 2,
      }),
    })
    const user = userEvent.setup()
    renderApp("/agents?embedded=1")

    expect(await screen.findByText("Weekly digest")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Agents" })).toBeInTheDocument()

    const toggle = screen.getByRole("switch", { name: "Enable Weekly digest" })
    expect(toggle).toBeChecked()
    await user.click(toggle)
    await waitFor(() =>
      expect(api.callsTo("admin.agents.update")[0]?.input).toEqual({
        publicId: agent.publicId,
        enabled: false,
      }),
    )

    await user.click(screen.getByRole("tab", { name: "Templates" }))
    const card = (await screen.findByText("Weekly Sales Summary")).closest("article")
    expect(card).not.toBeNull()
    expect(within(card as HTMLElement).getByText("Reports")).toBeInTheDocument()
    expect(within(card as HTMLElement).getByText(template.description)).toBeInTheDocument()
    await user.click(within(card as HTMLElement).getByRole("button", { name: "Add" }))
    await waitFor(() =>
      expect(api.callsTo("admin.agents.create")[0]?.input).toEqual({
        templateKey: template.key,
      }),
    )
  })

  it("links the last run session to the chat", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agents.templates": () => ({ items: [template] }),
      "admin.agents.list": () => ({ items: [agent] }),
      "admin.agents.runs.list": () => ({
        items: [
          {
            publicId: "agr_0000000001",
            trigger: "manual",
            periodKey: null,
            status: "done",
            sessionId: "ags_0000000001",
            summary: "All done",
            startedAt: 1,
            finishedAt: 2,
          },
        ],
      }),
    })
    renderApp("/agents?embedded=1")
    const link = await screen.findByRole("link", { name: "Open chat" })
    expect(link).toHaveAttribute("href", "/s/ags_0000000001")
  })

  it("hides the screen without agent:use", async () => {
    mockApi({ "admin.me": me(["orders:read"]) })
    renderApp("/agents?embedded=1")
    expect(
      await screen.findByText("You do not have permission for this action."),
    ).toBeInTheDocument()
  })

  it("shows an inline error on the row when its latest run fails to load", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agents.templates": () => ({ items: [template] }),
      "admin.agents.list": () => ({ items: [agent] }),
      "admin.agents.runs.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/agents?embedded=1")

    expect(await screen.findByText("Weekly digest")).toBeInTheDocument()
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })
})
