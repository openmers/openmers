import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const field = (key: string, rules: object, extra: object = {}) => ({
  id: `fld_${key}`,
  entity: "product",
  key,
  name: key,
  description: null,
  type: "text",
  list: false,
  translated: false,
  rules,
  public: true,
  labels: {},
  ...extra,
})

function open(items: unknown[]) {
  const api = mockApi({
    "admin.me": me(["products:read"]),
    "admin.products.list": () => ({ items: [], nextCursor: null }),
    "admin.fieldDefinitions.list": () => ({ items }),
    "admin.savedViews.list": () => ({
      items: [
        {
          id: "vw_1",
          name: "Linen only",
          filters: {
            fields: JSON.stringify([{ field: "product:fabric", op: "is", value: "Linen" }]),
          },
          hidden: [],
        },
      ],
    }),
  })
  renderApp("/products?embedded=1")
  const last = () => api.callsTo("admin.products.list").at(-1)?.input
  return last
}

it("filters the list by a field once it has a value, and from a saved view", async () => {
  const last = open([
    field("fabric", { filter: true, choices: ["Linen", "Wool"] }),
    field("organic", { filter: true }, { type: "boolean" }),
    field("shelf", {}),
  ])
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Filter by field" }))
  await user.click(screen.getByRole("button", { name: "Add filter" }))
  expect(last()).not.toHaveProperty("fields")
  await user.click(screen.getByRole("combobox", { name: "Value of condition 1" }))
  await user.click(await screen.findByRole("option", { name: "Wool" }))
  await waitFor(() =>
    expect(last()).toMatchObject({
      fields: [{ field: "product:fabric", op: "is", value: "Wool" }],
    }),
  )
  await user.keyboard("{Escape}")
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("button", { name: "Linen only" }))
  await waitFor(() => expect(last()).toMatchObject({ fields: [{ value: "Linen" }] }))
})

it("shows no such filter until a field allows it", async () => {
  open([field("shelf", {})])
  expect(await screen.findByRole("heading", { name: "Products" })).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Filter by field" })).not.toBeInTheDocument()
})
