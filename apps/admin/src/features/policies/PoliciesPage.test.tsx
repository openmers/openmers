import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { openBlanks } from "./policyRoles"

vi.mock("../../components/RichTextEditor", () => ({
  RichTextEditor: ({ value }: { value: string }) => <div data-testid="body">{value}</div>,
}))
afterEach(() => vi.unstubAllGlobals())

const page = { publicId: "pg_1", version: 0, title: "Privacy", live: true }
const api = (more: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({
    "admin.me": me(["pages:read", "pages:write", "settings:read"]),
    "admin.pages.policies.list": () => ({
      items: [
        { role: "privacy", required: true, automated: true, page },
        { role: "distance-sales", required: true, automated: false, page: null },
      ],
    }),
    "admin.pages.legalTemplates": () => [
      {
        key: "distance-sales-en",
        role: "distance-sales",
        lang: "en",
        title: "Distance sales agreement",
        bodyMd: "**Phone:** [phone number] {{address}}",
        previewHtml: '<p>Send to <span data-variable="days" tabindex="0">14</span></p>',
      },
    ],
    "admin.pages.list": () => ({ items: [], nextCursor: null }),
    "admin.pages.policies.variables": () => ({
      items: [
        { name: "address", label: "Store address", group: "shop", source: "store", value: null },
        { name: "days", label: "Return window", group: "shop", source: "returns", value: "14" },
      ],
    }),
    "admin.pages.policies.automate": () => ({ publicId: "pg_2", version: 0 }),
    "admin.pages.policies.save": () => ({ publicId: "pg_2", version: 0 }),
    "admin.returns.settings.get": () => ({ maxDays: 14, customerCanRequest: true }),
    ...more,
  })

it("shows which policies are published and which are still required", async () => {
  api()
  renderApp("/settings/policies?embedded=1")
  const privacy = within(await screen.findByRole("link", { name: /^Privacy policy/ }))
  expect(privacy.getByText("Published")).toBeInTheDocument()
  expect(privacy.getByText("Automated")).toBeInTheDocument()
  expect(privacy.queryByText("Required")).not.toBeInTheDocument()
  const sales = within(screen.getByRole("link", { name: /^Distance sales agreement/ }))
  expect(sales.getByText("Required")).toBeInTheDocument()
  expect(sales.getByText("No policy set")).toBeInTheDocument()
  expect(await screen.findByText("14 days to return")).toBeInTheDocument()
})

it("starts from the template and warns about blanks before it publishes", async () => {
  const { callsTo } = api()
  const user = userEvent.setup()
  renderApp("/settings/policies/distance-sales?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Insert template" }))
  expect(screen.getByLabelText("Title")).toHaveValue("Distance sales agreement")
  expect(screen.getByText(/Not set in your store yet: Store address/)).toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "Save" }))
  const dialog = within(await screen.findByRole("alertdialog"))
  expect(dialog.getByText(/Store address, \[phone number\]/)).toBeInTheDocument()
  expect(callsTo("admin.pages.policies.save")).toHaveLength(0)
  await user.click(dialog.getByRole("button", { name: "Publish anyway" }))
  await waitFor(() =>
    expect(callsTo("admin.pages.policies.save")[0]?.input).toMatchObject({
      role: "distance-sales",
      lang: "en",
      title: "Distance sales agreement",
    }),
  )
})

it("publishes the automated text and leads from a value to its setting", async () => {
  const { callsTo } = api()
  const user = userEvent.setup()
  renderApp("/settings/policies/distance-sales?embedded=1")
  await user.click(await screen.findByRole("switch", { name: "Use automated policy" }))
  await user.click(screen.getByText("14"))
  expect(screen.getByRole("link", { name: "Edit return rules" })).toHaveAttribute(
    "href",
    expect.stringContaining("/settings/returns"),
  )
  await user.click(screen.getByRole("button", { name: "Save" }))
  const dialog = within(await screen.findByRole("alertdialog"))
  await user.click(dialog.getByRole("button", { name: "Publish anyway" }))
  await waitFor(() =>
    expect(callsTo("admin.pages.policies.automate")[0]?.input).toEqual({ role: "distance-sales" }),
  )
})

it("finds blanks but not links", () => {
  expect(
    openBlanks("<p>[phone number] [see](https://x.test) [phone number] [ka&ccedil; g&uuml;n]</p>"),
  ).toEqual(["[phone number]", "[kaç gün]"])
})

it("closes on a click beside it, and asks first when something was changed", async () => {
  api()
  const user = userEvent.setup()
  const beside = () => document.querySelector('[data-slot="dialog-overlay"]') as Element
  renderApp("/settings/policies/distance-sales?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Insert template" }))
  await user.click(beside())
  const ask = within(await screen.findByRole("alertdialog"))
  await user.click(ask.getByRole("button", { name: "Cancel" }))
  expect(screen.getByLabelText("Title")).toHaveValue("Distance sales agreement")

  await user.click(beside())
  await user.click(await screen.findByRole("button", { name: "Discard" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

  await user.click(screen.getByRole("link", { name: /^Distance sales agreement/ }))
  await screen.findByRole("button", { name: "Insert template" })
  await user.click(beside())
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
})

it("keeps the form in place while the next language loads", async () => {
  const { callsTo } = api({
    "admin.pages.policies.variables": (input) =>
      (input as { lang: string }).lang === "en" ? { items: [] } : new Promise(() => {}),
  })
  const user = userEvent.setup()
  renderApp("/settings/policies/distance-sales?embedded=1")
  await user.click(await screen.findByRole("tab", { name: "Turkish" }))
  await waitFor(() => expect(callsTo("admin.pages.policies.variables")).toHaveLength(2))
  expect(screen.getByLabelText("Title")).toBeInTheDocument()
})
