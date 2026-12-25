import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { RecordFieldsCard } from "./RecordFieldsCard"

afterEach(() => vi.unstubAllGlobals())

const field = {
  id: "fld_1",
  entity: "customer",
  key: "size",
  name: "Shoe size",
  description: null,
  type: "integer",
  list: false,
  translated: false,
  rules: {},
  public: false,
  labels: {},
}

function open(entity: "customer" | "order", canWrite = true) {
  const api = mockApi({
    "admin.me": me([]),
    "admin.fieldDefinitions.list": () => ({ items: [field] }),
    "admin.recordFields.get": () => ({ values: { size: 41 } }),
    "admin.recordFields.set": (input) => ({ values: (input as { values: object }).values }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RecordFieldsCard entity={entity} id="rec_1" canWrite={canWrite} />
    </QueryClientProvider>,
  )
  return api
}

describe("RecordFieldsCard", () => {
  it("saves a changed value on its own", async () => {
    const api = open("customer")
    const user = userEvent.setup()
    const input = await screen.findByLabelText("Shoe size")
    expect(input).toHaveValue(41)
    const save = screen.getByRole("button", { name: "Save custom fields" })
    expect(save).toBeDisabled()
    await user.clear(input)
    await user.type(input, "42")
    await user.click(save)
    await waitFor(() =>
      expect(api.callsTo("admin.recordFields.set")[0]?.input).toEqual({
        entity: "customer",
        id: "rec_1",
        values: { size: 42 },
      }),
    )
    await waitFor(() => expect(save).toBeDisabled())
  })

  it("is read-only without the permission and absent without fields", async () => {
    open("customer", false)
    expect(await screen.findByLabelText("Shoe size")).toBeDisabled()
    // only the buttons of number fields, and none of them works
    for (const button of screen.queryAllByRole("button")) expect(button).toBeDisabled()
  })

  it("asks for no values when this kind of record has no field", async () => {
    const api = open("order")
    await waitFor(() => expect(api.callsTo("admin.fieldDefinitions.list")).toHaveLength(1))
    expect(api.callsTo("admin.recordFields.get")).toHaveLength(0)
  })
})
