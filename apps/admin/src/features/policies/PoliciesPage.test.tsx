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
const api = () =>
  mockApi({
    "admin.me": me(["pages:read", "pages:write", "settings:read"]),
    "admin.pages.policies.list": () => ({
      items: [
        { role: "privacy", required: true, page },
        { role: "distance-sales", required: true, page: null },
      ],
    }),
    "admin.pages.legalTemplates": () => [
      {
        key: "distance-sales-en",
        role: "distance-sales",
        lang: "en",
        title: "Distance sales agreement",
        bodyMd: "**Phone:** [phone number]",
      },
    ],
    "admin.pages.list": () => ({ items: [], nextCursor: null }),
    "admin.pages.policies.save": () => ({ publicId: "pg_2", version: 0 }),
    "admin.returns.settings.get": () => ({ maxDays: 14, customerCanRequest: true }),
  })

it("shows which policies are published and which are still required", async () => {
  api()
  renderApp("/settings/policies?embedded=1")
  const privacy = within(await screen.findByRole("link", { name: /^Privacy policy/ }))
  expect(privacy.getByText("Published")).toBeInTheDocument()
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
  expect(screen.getByText("Still to fill in: [phone number]")).toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "Publish" }))
  const dialog = within(await screen.findByRole("alertdialog"))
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

it("finds blanks but not links", () => {
  expect(
    openBlanks("<p>[phone number] [see](https://x.test) [phone number] [ka&ccedil; g&uuml;n]</p>"),
  ).toEqual(["[phone number]", "[kaç gün]"])
})
