import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { readyTemplates } from "../messages/readyTemplates"

vi.mock("../../components/RichTextEditor", () => ({ RichTextEditor: () => null }))
afterEach(() => vi.unstubAllGlobals())

const saved = {
  publicId: "cmp_1",
  name: "News",
  subject: "Hello",
  channel: "email",
  previewText: "",
  blocks: [{ type: "text", html: "<p>Hi</p>" }],
  status: "draft",
  group: { id: "grp_vip", name: "VIP" },
  scheduledAt: null,
  recipientCount: 0,
  pendingCount: 0,
  sentCount: 0,
  skippedCount: 0,
  failedCount: 0,
  createdAt: 0,
  updatedAt: 0,
}
const own = {
  id: "mtp_1",
  name: "Monthly",
  channel: "email",
  subject: "This month",
  previewText: "",
  blocks: [{ type: "text", html: "<p>News</p>" }],
  createdAt: 0,
  updatedAt: 0,
}

const api = (more: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.customers.groups.list": () => ({ items: [{ id: "grp_vip", name: "VIP" }] }),
    "admin.customers.groups.smartList": () => ({ items: [] }),
    "admin.campaigns.audience": () => ({ count: 12, sample: [] }),
    "admin.campaigns.list": () => ({ items: [saved] }),
    "admin.campaigns.get": () => saved,
    "admin.messageTemplates.list": () => ({ items: [own] }),
    "admin.messageTemplates.render": () => ({ html: "<p>drawn</p>" }),
    ...more,
  })

it("starts from a ready template for a group, shows how it looks and saves a draft", async () => {
  const calls = api({ "admin.campaigns.create": () => saved })
  const user = userEvent.setup()
  renderApp("/campaigns/new?embedded=1&group=grp_vip")
  expect(await screen.findByRole("link", { name: /^Monthly/ })).toBeInTheDocument()
  await user.click(screen.getByRole("link", { name: /^Sale/ }))

  expect(await screen.findByLabelText("Subject")).toHaveValue("Our sale has started")
  expect(await screen.findByText(/12 customers now\./)).toBeInTheDocument()
  expect(await screen.findByTitle("E-mail preview")).toHaveAttribute("srcdoc", "<p>drawn</p>")
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()

  await user.type(screen.getByLabelText("Name"), "Winter")
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(calls.callsTo("admin.campaigns.create")).toHaveLength(1))
  const input = calls.callsTo("admin.campaigns.create")[0]!.input as typeof saved
  expect(input).toMatchObject({ name: "Winter", subject: "Our sale has started", group: "grp_vip" })
  expect(input.blocks.map(({ type }) => type)).toEqual(["text", "products", "button"])
  // the draft opens on a page of its own
  expect(await screen.findByRole("button", { name: "Send me a test" })).toBeEnabled()
})

it("puts an own template in the place of what a draft says, and keeps a draft as one", async () => {
  const calls = api({ "admin.messageTemplates.create": () => own })
  const user = userEvent.setup()
  renderApp("/campaigns/cmp_1?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Templates" }))
  await user.click(await screen.findByRole("menuitem", { name: "Save as template" }))
  await waitFor(() =>
    expect(calls.callsTo("admin.messageTemplates.create")[0]?.input).toMatchObject({
      name: "Hello",
      blocks: saved.blocks,
    }),
  )
  await user.click(screen.getByRole("button", { name: "Templates" }))
  await user.click(await screen.findByRole("menuitem", { name: "Monthly" }))
  await user.click(await screen.findByRole("button", { name: "Use it" }))
  expect(await screen.findByDisplayValue("This month")).toBeInTheDocument()
  // what is not saved yet cannot be sent
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled()
})

it("tries a draft on oneself, then sends it at a chosen time to the group it names", async () => {
  const calls = api({
    "admin.campaigns.testSend": () => ({ status: "sent" }),
    "admin.campaigns.preview": () => ({ count: 2, sample: ["a@x.test"] }),
    "admin.campaigns.queue": () => ({ campaign: saved, queued: 2 }),
  })
  const user = userEvent.setup()
  renderApp("/campaigns/cmp_1?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Send me a test" }))
  expect(await screen.findByText("Test sent to your own address")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Send" }))
  expect(await screen.findByText(/the customers in “VIP”/)).toBeInTheDocument()
  await screen.findByText("2 recipient(s) will receive this email.")
  fireEvent.change(screen.getByLabelText(/Send later/), { target: { value: "2030-01-02T09:30" } })
  await user.click(screen.getByRole("button", { name: "Schedule" }))
  await waitFor(() =>
    expect(calls.callsTo("admin.campaigns.queue")[0]?.input).toEqual({
      publicId: "cmp_1",
      at: Date.parse("2030-01-02T09:30"),
    }),
  )
})

it("asks before it stops a campaign on its way or deletes a draft", async () => {
  for (const [name, path, status] of [
    ["Stop", "admin.campaigns.stop", "queued"],
    ["Delete", "admin.campaigns.delete", "draft"],
  ] as const) {
    const calls = api({
      "admin.campaigns.get": () => ({ ...saved, status }),
      [path]: () => ({ ...saved, ok: true }),
    })
    const user = userEvent.setup()
    const { unmount } = renderApp("/campaigns/cmp_1?embedded=1")
    await user.click(await screen.findByRole("button", { name }))
    const dialog = within(await screen.findByRole("alertdialog"))
    expect(calls.callsTo(path)).toHaveLength(0)
    await user.click(dialog.getByRole("button", { name }))
    await waitFor(() => expect(calls.callsTo(path)).toHaveLength(1))
    unmount()
  }
})

it("writes the templates in the shop's language", () => {
  const sale = (lang: string) => readyTemplates(lang).find(({ id }) => id === "sale")
  expect(sale("tr-TR")?.subject).toBe("İndirim başladı")
  expect(sale("de")?.subject).toBe("Our sale has started")
  expect(sale("de")?.blocks.at(-1)).toEqual({ type: "button", label: "Shop the sale", url: "/" })
})
