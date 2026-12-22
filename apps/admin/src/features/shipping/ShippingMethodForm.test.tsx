import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ShippingMethodForm } from "./ShippingMethodForm"
import { emptyShipping, type FieldErrors } from "./shippingForm"

const errors: FieldErrors = {
  zoneId: "Must be at most 64 characters.",
  taxCategoryCode: "Tax category is required.",
  pickupLocationId: "Must be at most 64 characters.",
}

function renderForm(props: {
  errors: FieldErrors
  zones?: { id: string; name: string }[]
  taxCategories?: { code: string; name: string }[]
  pickupLocations?: { publicId: string; name: string }[]
}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ShippingMethodForm
        mode="create"
        values={emptyShipping}
        errors={props.errors}
        canSave
        pending={false}
        onChange={() => undefined}
        onSubmit={() => undefined}
        zones={props.zones}
        taxCategories={props.taxCategories}
        pickupLocations={props.pickupLocations}
      />
    </QueryClientProvider>,
  )
}

describe("ShippingMethodForm field errors", () => {
  it("links select errors to their triggers with stable ids", () => {
    renderForm({
      errors,
      zones: [{ id: "zon_1", name: "Europe" }],
      taxCategories: [{ code: "standard", name: "Standard" }],
      pickupLocations: [{ publicId: "loc_1", name: "Store" }],
    })

    for (const [id, message] of [
      ["zoneId", errors.zoneId],
      ["taxCategoryCode", errors.taxCategoryCode],
      ["pickupLocationId", errors.pickupLocationId],
    ] as const) {
      const trigger = document.getElementById(id)
      expect(trigger).not.toBeNull()
      expect(trigger).toHaveAttribute("aria-invalid", "true")
      expect(trigger).toHaveAttribute("aria-describedby", `${id}-error`)
      const hint = document.getElementById(`${id}-error`)
      expect(hint).toHaveTextContent(message ?? "")
      expect(hint).toHaveAttribute("role", "alert")
    }
  })

  it("links text fallback errors to their inputs with stable ids", () => {
    renderForm({ errors })

    for (const [id, label, message] of [
      ["zoneId", "Zone ID", errors.zoneId],
      ["taxCategoryCode", "Tax category code", errors.taxCategoryCode],
      ["pickupLocationId", "Pickup location ID", errors.pickupLocationId],
    ] as const) {
      const input = screen.getByLabelText(label)
      expect(input).toHaveAttribute("aria-invalid", "true")
      expect(input).toHaveAttribute("aria-describedby", `${id}-error`)
      const hint = document.getElementById(`${id}-error`)
      expect(hint).toHaveTextContent(message ?? "")
      expect(hint).toHaveAttribute("role", "alert")
    }
  })

  it("shows no field errors for a clean form", () => {
    renderForm({
      errors: {},
      zones: [],
      taxCategories: [],
      pickupLocations: [],
    })

    for (const id of ["zoneId", "taxCategoryCode", "pickupLocationId"]) {
      expect(document.getElementById(`${id}-error`)).toBeNull()
      expect(document.getElementById(id)).not.toHaveAttribute("aria-invalid")
    }
    expect(screen.queryByRole("alert")).toBeNull()
  })
})
