import {
  Button,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
} from "@openmers/ui"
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
          <FocusModalTitle>Add variant</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>{fields}</FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={pending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="submit" isLoading={pending}>
            Add
          </Button>
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
