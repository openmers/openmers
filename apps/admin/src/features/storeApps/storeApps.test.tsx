import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

const icon = { glyph: "package", color: "orange" }
const app = {
  key: "depot",
  name: "Depot notes",
  icon,
  description: "Notes for the depot",
  enabled: true,
  currentVersion: 2,
  permissions: ["orders:read"],
  hasPage: true,
  health: { state: "ok", error: null, unused: false },
  drafts: [{ id: "sad_1", updatedAt: 0, source: null }],
}
const review = (more: object = {}) => ({
  id: "sad_1",
  app: { key: "depot", name: "Depot notes", icon },
  status: "open",
  revision: 4,
  liveVersion: 2,
  outdated: false,
  problems: [],
  files: [{ name: "run.js", bytes: 3 }],
  changes: [{ name: "run.js", before: "a\nb", after: "a\nc" }],
  permissions: { added: ["stock:read"], removed: [], kept: ["orders:read"] },
  functions: ["run"],
  events: [{ on: "order.placed", run: "run" }],
  schedules: [],
  hasPage: false,
  services: [{ host: "api.ptt.test", key: "PTT_KEY", ready: true }],
  checkout: null,
  storefront: null,
  buyers: { orderInfo: false, mail: false, credit: null },
  ...more,
})
const WRITE = ["apps:read", "apps:write"]
const draftPage = (more: object = {}, permissions = WRITE, routes: object = {}) => {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.storeApps.drafts.review": () => review(more),
    "admin.storeApps.drafts.apply": () => ({ version: 3 }),
    "admin.storeApps.drafts.try": () => ({
      ok: true,
      output: { n: 1 },
      error: null,
      message: null,
      logs: ["hello"],
    }),
    "admin.storeApps.list": () => ({ available: true, items: [app] }),
    "admin.apps.list": () => ({ items: [] }),
    ...routes,
  })
  renderApp("/settings/apps/drafts/sad_1?embedded=1")
  return api
}

describe("the shop's own apps", () => {
  it("lists apps with their state, rights and drafts", async () => {
    const { callsTo } = mockApi({
      "admin.me": me(WRITE),
      "admin.storeApps.list": () => ({ available: false, items: [app] }),
      "admin.storeApps.setEnabled": () => ({ ok: true }),
      "admin.apps.list": () => ({ items: [] }),
    })
    renderApp("/settings/apps?embedded=1")
    expect(await screen.findByText("Depot notes")).toBeInTheDocument()
    expect(screen.getByText("May use: orders:read")).toBeInTheDocument()
    expect(screen.getByText(/not set up to run apps/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Review draft/ })).toHaveAttribute(
      "href",
      expect.stringContaining("/settings/apps/drafts/sad_1"),
    )
    await userEvent.click(screen.getByRole("button", { name: "Pause" }))
    await waitFor(() =>
      expect(callsTo("admin.storeApps.setEnabled")[0]?.input).toEqual({
        key: "depot",
        enabled: false,
      }),
    )
  })

  it("names what fails and lets the agent repair it", async () => {
    const health = { state: "stopped", error: "run: no paper", unused: false }
    const { callsTo } = mockApi({
      "admin.me": me([...WRITE, "agent:use"]),
      "admin.storeApps.list": () => ({ available: true, items: [{ ...app, health }] }),
      "admin.storeApps.setEnabled": () => ({ ok: true }),
      "admin.storeApps.check": () => ({ problems: [] }),
      "admin.agent.sessions.create": () => ({ id: "ags_1" }),
      "admin.agent.send": () => ({ ok: true }),
      "admin.apps.list": () => ({ items: [] }),
    })
    const { router } = renderApp("/settings/apps?embedded=1")
    expect(await screen.findByText(/run: no paper/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Resume and check" }))
    await waitFor(() => expect(callsTo("admin.storeApps.check")).toHaveLength(1))
    expect(callsTo("admin.storeApps.setEnabled")).toHaveLength(1)
    await userEvent.click(screen.getByRole("button", { name: "Ask the agent to repair it" }))
    await waitFor(() => expect(router.state.location.pathname).toContain("ags_1"))
    expect(callsTo("admin.agent.send")[0]?.input).toMatchObject({ sessionId: "ags_1" })
  })

  it("applies exactly the reviewed revision after naming the new rights", async () => {
    const { callsTo } = draftPage()
    expect(await screen.findByText("After order.placed: run")).toBeInTheDocument()
    expect(screen.getByText("stock:read")).toBeInTheDocument()
    expect(screen.getByText("api.ptt.test, with your saved key PTT_KEY")).toBeInTheDocument()
    expect(screen.getByText("- b")).toBeInTheDocument()
    expect(screen.getByText("+ c")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog).toHaveTextContent("new rights in the shop: stock:read")
    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }))
    await waitFor(() =>
      expect(callsTo("admin.storeApps.drafts.apply")[0]?.input).toEqual({
        id: "sad_1",
        revision: 4,
        passOnFailure: false,
      }),
    )
  })

  it("asks what happens to orders when a checkout rule gives no answer", async () => {
    const field = { label: "ID number", required: true, place: "address" as const }
    const checkout = { fields: [field], rule: "check", passOnFailure: false }
    const { callsTo } = draftPage({ checkout })
    expect(
      await screen.findByText(/ID number \(required\): at the end of the address/),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("combobox", { name: /does not answer/ }))
    await userEvent.click(await screen.findByRole("option", { name: "Let the order through" }))
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }))
    await waitFor(() =>
      expect(callsTo("admin.storeApps.drafts.apply")[0]?.input).toMatchObject({
        passOnFailure: true,
      }),
    )
  })

  it("says what visitors see and may run, and what reaches buyers", async () => {
    // problems keep the trial frames away, which need a real browser
    draftPage({
      problems: ["broken"],
      buyers: { orderInfo: true, mail: true, credit: { dailyMax: 5000, currency: "USD" } },
      storefront: {
        pages: [{ path: "help", title: "Help" }],
        places: ["cart"],
        functions: ["verify"],
      },
    })
    expect(await screen.findByText(/visits the shop can run: verify.*in the cart/)).toBeVisible()
    expect(screen.getByText(/Help — \/apps\/.*\/help/)).toBeInTheDocument()
    expect(screen.getByText(/may send e-mail to buyers/)).toBeInTheDocument()
    expect(screen.getByText(/store credit.* \$50\.00 a day/)).toBeInTheDocument()
  })

  it("takes a key that a service still needs", async () => {
    const service = (host: string) => ({ host, key: "PTT_KEY", ready: false })
    const { callsTo } = draftPage({ services: [service("a.test"), service("b.test")] }, WRITE, {
      "admin.serviceKeys.save": () => ({ name: "PTT_KEY" }),
    })
    await userEvent.type(await screen.findByLabelText("PTT_KEY"), "secret")
    await userEvent.click(screen.getByRole("button", { name: "Save key" }))
    await waitFor(() =>
      expect(callsTo("admin.serviceKeys.save")[0]?.input).toEqual({
        name: "PTT_KEY",
        hosts: ["a.test", "b.test"],
        value: "secret",
      }),
    )
  })

  it("does not offer to apply a draft with problems", async () => {
    draftPage({ problems: ["run.js: broken"] })
    expect(await screen.findByText("run.js: broken")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled()
  })

  it("offers to move an outdated draft first", async () => {
    draftPage({ outdated: true })
    expect(await screen.findByRole("button", { name: /Move onto/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Apply" })).not.toBeInTheDocument()
  })

  it("shows a draft without actions to someone who may only read", async () => {
    draftPage({}, ["apps:read"])
    expect(await screen.findByText("After order.placed: run")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Apply|Discard|Run/ })).not.toBeInTheDocument()
  })

  it("runs a function by hand and shows what it answered", async () => {
    const { callsTo } = draftPage()
    await userEvent.type(await screen.findByLabelText("Input (JSON)"), "[[1]")
    await userEvent.click(screen.getByRole("button", { name: "Run" }))
    expect(await screen.findByText(/hello/)).toHaveTextContent('"n": 1')
    expect(callsTo("admin.storeApps.drafts.try")[0]?.input).toEqual({
      id: "sad_1",
      run: "run",
      input: [1],
    })
  })

  it("runs a function on a copy and says what would change", async () => {
    const step = { step: "run", ok: true, output: null, error: null, message: null, logs: [] }
    const { callsTo } = draftPage({}, WRITE, {
      "admin.storeApps.drafts.rehearse": () => ({
        steps: [step],
        changes: [{ action: "orders:write", entity: "ord_1", after: null }],
        started: [{ what: "order.cancelled", times: 1 }],
      }),
    })
    await userEvent.click(await screen.findByRole("button", { name: /on a copy/ }))
    expect(await screen.findByText("orders:write ord_1")).toBeInTheDocument()
    expect(screen.getByText(/order\.cancelled \(1\)/)).toBeInTheDocument()
    expect(callsTo("admin.storeApps.drafts.rehearse")[0]?.input).toEqual({
      id: "sad_1",
      steps: [{ run: "run", input: null }],
    })
  })

  it("puts apps the admin may open into the main menu", async () => {
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.storeApps.menu": () => ({
        items: [{ key: "depot", name: "Depot notes", icon, version: 1 }],
      }),
    })
    renderApp("/home?embedded=1")
    const link = await screen.findByRole("link", { name: /Depot notes/ })
    expect(link).toHaveAttribute("href", expect.stringContaining("/apps/depot"))
    expect(link).toHaveTextContent("New")
    await userEvent.click(link)
    await waitFor(() => expect(link).not.toHaveTextContent("New"))
    await userEvent.click(screen.getByRole("button", { name: "Apps" }))
    expect(screen.queryByRole("link", { name: /Depot notes/ })).not.toBeInTheDocument()
  })
})
