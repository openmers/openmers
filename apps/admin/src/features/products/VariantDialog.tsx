import { Button, FocusModal } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { VariantForm } from "./VariantForm"
import type { TaxCategory, VariantOption } from "./variantFormState"

/** Adds a variant; the form is mounted only while open, so each open starts empty. */
export function VariantDialog({
  disabled = false,
  ...form
}: {
  productId: string
  options: VariantOption[]
  taxCategories: TaxCategory[]
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="small" disabled={disabled} onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        {m.add_variant()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        {open ? <VariantForm {...form} onDone={() => setOpen(false)} /> : null}
      </FocusModal>
    </>
  )
}
