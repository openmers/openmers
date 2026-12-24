import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { mailTemplates } from "./mailTemplates"

vi.mock("../../components/RichTextEditor", () => ({
  RichTextEditor: ({ value }: { value: string }) => <div data-testid="body">{value}</div>,
}))
afterEach(() => vi.unstubAllGlobals())

const saved = {
  publicId: "cmp_1",
  name: "News",
  subject: "Hello",
  body: "<p>Hi</p>",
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

it("starts from a template, says who gets it and shows how it looks", async () => {
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.campaigns.list": () => ({ items: [] }),
    "admin.customers.groups.list": () => ({ items: [{ id: "grp_vip", name: "VIP" }] }),
    "admin.customers.groups.smartList": () => ({ items: [] }),
    "admin.campaigns.audience": () => ({ count: 12, sample: [] }),
    "admin.campaigns.render": () => ({ html: "<p>drawn</p>" }),
    "admin.campaigns.create": () => saved,
  })
  const user = userEvent.setup()
  renderApp("/campaigns?embedded=1")
  await user.click(await screen.findByRole("button", { name: "New campaign" }))
  await user.click(await screen.findByRole("button", { name: /^Sale/ }))

  expect(screen.getByLabelText("Subject")).toHaveValue("Our sale has started")
  expect(await screen.findByText(/12 customers now\./)).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Preview" }))
  expect(await screen.findByTitle("E-mail preview")).toHaveAttribute("srcdoc", "<p>drawn</p>")
  await user.keyboard("{Escape}")

  await user.type(screen.getByLabelText("Name"), "Winter")
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(api.callsTo("admin.campaigns.create")[0]?.input).toMatchObject({
      name: "Winter",
      subject: "Our sale has started",
      group: null,
    }),
  )
})

it("sends at a chosen time to the group it names", async () => {
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.campaigns.list": () => ({ items: [saved] }),
    "admin.campaigns.preview": () => ({ count: 2, sample: [] }),
    "admin.campaigns.queue": () => ({ campaign: saved, queued: 2 }),
  })
  const user = userEvent.setup()
  renderApp("/campaigns?embedded=1")
  expect(await screen.findByRole("cell", { name: "VIP" })).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Send" }))
  expect(await screen.findByText(/the customers in “VIP”/)).toBeInTheDocument()
  await screen.findByText("2 recipient(s) will receive this email.")
  fireEvent.change(screen.getByLabelText(/Send later/), { target: { value: "2030-01-02T09:30" } })
  await user.click(screen.getByRole("button", { name: "Schedule" }))
  await waitFor(() =>
    expect(api.callsTo("admin.campaigns.queue")[0]?.input).toEqual({
      publicId: "cmp_1",
      at: Date.parse("2030-01-02T09:30"),
    }),
  )
})

it("writes the templates in the shop's language", () => {
  const subject = (lang: string) => mailTemplates(lang).find(({ id }) => id === "sale")?.subject
  expect(subject("tr-TR")).toBe("İndirim başladı")
  expect(subject("de")).toBe("Our sale has started")
})
