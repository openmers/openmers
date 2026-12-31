import {
  Button,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { useVariantForm } from "./useVariantForm"
import type { TaxCategory, VariantOption } from "./variantFormState"

/** Form of a new variant; writes only through the variant endpoint and reloads the product. */
export function VariantForm(props: {
  productId: string
  options: VariantOption[]
  taxCategories: TaxCategory[]
  onDone: () => void
}) {
  const { fields, submit, pending } = useVariantForm(props)
  return (
    <FocusModalContent>
      <form onSubmit={submit}>
        <FocusModalHeader>
          <FocusModalTitle>{m.add_variant()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>{fields}</FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={pending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button type="submit" isLoading={pending}>
            <Plus aria-hidden />
            {m.add_2()}
          </Button>
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
