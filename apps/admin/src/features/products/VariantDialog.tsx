import { Button, FocusModal } from "@openmers/ui"
import { useState } from "react"
import { VariantForm } from "./VariantForm"
import type { TaxCategory, VariantDetail, VariantOption } from "./variantFormState"

/** Trigger button plus modal; the form is mounted only while open so each open reseeds from `variant`. */
export function VariantDialog({
  productId,
  options,
  taxCategories,
  variant,
  disabled = false,
}: {
  productId: string
  options: VariantOption[]
  taxCategories: TaxCategory[]
  variant?: VariantDetail
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size="small"
        variant={variant ? "secondary" : "primary"}
        aria-label={variant ? `Edit ${variant.sku}` : undefined}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {variant ? "Edit" : "Add variant"}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        {open ? (
          <VariantForm
            productId={productId}
            options={options}
            taxCategories={taxCategories}
            variant={variant}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </FocusModal>
    </>
  )
}
