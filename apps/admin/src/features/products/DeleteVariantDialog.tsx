import {
  Button,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { type VariantDetail, variantErrorMessage } from "./variantFormState"

/** Confirms and soft-deletes one variant; the server refuses the last variant and stale versions. */
export function DeleteVariantDialog({
  productId,
  variant,
  onClose,
}: {
  productId: string
  variant: VariantDetail
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () =>
      rpc.admin.products.variants.remove({
        publicId: variant.publicId,
        productPublicId: productId,
        version: variant.version,
      }),
    onSuccess: () => {
      toast.success(m.variant_deleted())
      onClose()
      // Refresh the product read model; the form above keeps its unsaved edits.
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: productId } }),
      })
    },
    // The server's sentence names the reason (last variant, stale version), so show it as-is.
    onError: (error) => toast.error(variantErrorMessage(error)),
  })

  return (
    <Prompt open onOpenChange={onClose}>
      <PromptContent>
        <PromptHeader>
          <PromptTitle>{m.delete_variant()}</PromptTitle>
          <PromptDescription>
            {m.delete_from_this_product_this_cannot_be_undone({ sku: variant.sku })}
          </PromptDescription>
        </PromptHeader>
        <PromptFooter>
          <PromptCancel disabled={remove.isPending}>{m.cancel()}</PromptCancel>
          <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
            {m.delete()}
          </PromptAction>
        </PromptFooter>
      </PromptContent>
    </Prompt>
  )
}
