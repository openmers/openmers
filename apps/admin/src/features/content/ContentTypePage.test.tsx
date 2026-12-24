import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const type = { id: "cty_1", handle: "size-chart", name: "Size chart", entries: 1 }
const entry = {
  id: "cen_1",
  typeId: "cty_1",
  handle: "shirts",
  name: "Shirts",
  status: "active",
  customFields: { small: 36 },
  version: 2,
  updatedAt: 0,
}
const small = {
  id: "fld_1",
  entity: "cty_1",
  key: "small",
  name: "Small",
  description: null,
  type: "integer",
  list: false,
  translated: false,
  rules: {},
  public: true,
  labels: {},
}

function open(path: string) {
  const api = mockApi({
    "admin.me": me(["pages:read", "pages:write", "settings:write"]),
    "admin.contentTypes.list": () => ({ items: [type] }),
    "admin.contentTypes.create": () => ({ item: type }),
    "admin.contentEntries.list": () => ({ items: [entry], nextCursor: null }),
    "admin.contentEntries.update": () => ({ item: entry }),
    "admin.contentEntries.create": () => ({ item: entry }),
    "admin.fieldDefinitions.list": () => ({ items: [small] }),
  })
  renderApp(`${path}?embedded=1`)
  return api
}

describe("Content types", () => {
  it("creates a type and opens it", async () => {
    const api = open("/content")
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "New content type" }))
    await user.type(await screen.findByLabelText("Name"), "Size chart")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.contentTypes.create")[0]?.input).toEqual({ name: "Size chart" }),
    )
    expect(await screen.findByRole("heading", { name: "Entries" })).toBeInTheDocument()
  })

  it("edits an entry with the fields of its type", async () => {
    const api = open("/content/cty_1")
    const user = userEvent.setup()
    await user.click(await screen.findByText("Shirts"))
    const dialog = await screen.findByRole("dialog")
    const input = await within(dialog).findByLabelText("Small")
    expect(input).toHaveValue(36)
    await user.clear(input)
    await user.type(input, "38")
    await user.click(within(dialog).getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.contentEntries.update")[0]?.input).toEqual({
        id: "cen_1",
        version: 2,
        patch: {
          name: "Shirts",
          handle: "shirts",
          status: "active",
          customFields: { small: 38 },
        },
      }),
    )
  })

  it("opens a field on a page of its own and leads back to the type", async () => {
    open("/content/cty_1")
    const user = userEvent.setup()
    await user.click(await screen.findByRole("link", { name: "Small" }))
    expect(await screen.findByLabelText("Name")).toHaveValue("Small")
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(await screen.findByRole("heading", { name: "Entries" })).toBeInTheDocument()
  })
})
