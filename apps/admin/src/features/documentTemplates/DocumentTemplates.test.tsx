import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const slip = {
  id: "packing_slip",
  kind: "packing_slip",
  name: null,
  customized: false,
  updatedAt: null,
  html: "<h1>{{ shop.name }}</h1>",
  fields: null,
  variables: ["shop.name", "label.item"],
}
const pickList = {
  ...slip,
  id: "pick_list",
  kind: "pick_list",
  html: null,
  fields: ["shelf", "name", "quantity"],
  variables: [],
}

const setup = (get: () => unknown) =>
  mockApi({
    "admin.me": me(["orders:read", "settings:read", "settings:write"]),
    "admin.documents.templates.get": get,
    "admin.documents.templates.update": (input) => ({ ...slip, ...(input as object) }),
    "admin.documents.templates.create": (input) => ({
      ...slip,
      ...(input as object),
      id: "dtp_1",
      kind: "custom",
    }),
    "admin.documents.templates.preview": () => ({ html: "<p>preview</p>" }),
  })

describe("document templates", () => {
  it("saves the HTML of a built-in document without a name", async () => {
    const api = setup(() => slip)
    renderApp("/settings/shipping/documents/packing_slip")
    expect(await screen.findByTitle("Template preview")).toBeInTheDocument()
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "Edit" }))
    fireEvent.change(screen.getByLabelText("HTML"), { target: { value: "<p>New</p>" } })
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.documents.templates.update")[0]?.input).toEqual({
        id: "packing_slip",
        html: "<p>New</p>",
      }),
    )
  })

  it("moves, adds and keeps the columns of the pick list", async () => {
    const api = setup(() => pickList)
    renderApp("/settings/shipping/documents/pick_list")
    const columns = await screen.findByRole("list", { name: "Columns" })
    expect(within(columns).getByRole("switch", { name: "Product" })).toBeDisabled()
    await userEvent.click(within(columns).getByRole("button", { name: "Move Shelf down" }))
    await userEvent.click(within(columns).getByRole("switch", { name: "Order tags" }))
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.documents.templates.update")[0]?.input).toEqual({
        id: "pick_list",
        fields: ["name", "shelf", "quantity", "tags"],
      }),
    )
  })

  it("creates a document from a copy of another", async () => {
    const api = setup(() => slip)
    renderApp("/settings/shipping/documents/new?from=packing_slip")
    expect(await screen.findByLabelText("Name")).toHaveValue("Copy of Packing slip")
    await userEvent.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(api.callsTo("admin.documents.templates.create")[0]?.input).toEqual({
        name: "Copy of Packing slip",
        html: slip.html,
      }),
    )
  })
})
