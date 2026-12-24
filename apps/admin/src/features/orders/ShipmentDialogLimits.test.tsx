import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
import { CreateShipmentDialog } from "./CreateShipmentDialog"
import { ReturnShipmentForm } from "./ReturnShipmentForm"
import { StartReturnDialog } from "./StartReturnDialog"

afterEach(() => vi.unstubAllGlobals())

const lines = [{ id: "line_1", name: "Sneaker", quantity: 2 }]

const shipment = {
  id: "ret_1",
  returnCode: null,
  shipmentStatus: null,
  shipmentCarrier: null,
  trackingNumber: null,
}

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe("CreateShipmentDialog", () => {
  it("hides the line alert on open and announces it after the quantity changes", async () => {
    mockApi({})
    const user = userEvent.setup()
    renderWithQuery(
      <CreateShipmentDialog
        open
        onOpenChange={() => undefined}
        orderId="ord_1"
        lines={lines}
        onCreated={() => undefined}
      />,
    )

    expect(screen.getByLabelText("Carrier")).toHaveAttribute("maxLength", "120")
    expect(screen.getByLabelText("Tracking number")).toHaveAttribute("maxLength", "120")
    expect(screen.queryByText("Select at least one line.")).toBeNull()

    const qty = screen.getByLabelText("Qty")
    await user.clear(qty)
    await user.type(qty, "0")
    expect(await screen.findByRole("alert")).toHaveTextContent("Select at least one line.")
  })
})

describe("an order that is read again while a dialog is open", () => {
  const fresh = () => lines.map((line) => ({ ...line }))
  const common = { onOpenChange: () => undefined, orderId: "ord_1", onCreated: () => undefined }

  it.each([
    ["shipment", CreateShipmentDialog, "Tracking number"],
    ["return", StartReturnDialog, "Reason"],
  ] as const)(
    "keeps what was typed for the %s, and starts empty next time",
    async (_, Dialog, field) => {
      mockApi({})
      const user = userEvent.setup()
      const client = new QueryClient()
      const ui = (open: boolean) => (
        <QueryClientProvider client={client}>
          <Dialog {...common} open={open} lines={fresh()} />
        </QueryClientProvider>
      )
      const { rerender } = render(ui(true))
      await user.type(screen.getByLabelText(field), "ABC")
      rerender(ui(true))
      expect(screen.getByLabelText(field)).toHaveValue("ABC")
      rerender(ui(false))
      rerender(ui(true))
      expect(screen.getByLabelText(field)).toHaveValue("")
    },
  )
})

describe("StartReturnDialog", () => {
  it("hides the line alert on open and announces it after its controls change", async () => {
    mockApi({})
    const user = userEvent.setup()
    renderWithQuery(
      <StartReturnDialog
        open
        onOpenChange={() => undefined}
        orderId="ord_1"
        lines={lines}
        onCreated={() => undefined}
      />,
    )

    expect(screen.queryByText("Select at least one line.")).toBeNull()
    await user.click(screen.getByRole("checkbox", { name: "Return Sneaker" }))
    await user.click(screen.getByRole("checkbox", { name: "Return Sneaker" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Select at least one line.")
  })
})

describe("ReturnShipmentForm", () => {
  it("caps carrier and tracking at 120 characters", () => {
    mockApi({})
    renderWithQuery(<ReturnShipmentForm data={shipment} onSaved={() => undefined} />)

    expect(screen.getByLabelText("Carrier")).toHaveAttribute("maxLength", "120")
    expect(screen.getByLabelText("Tracking number")).toHaveAttribute("maxLength", "120")
  })
})
