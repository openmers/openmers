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
import { useState } from "react"
import { rpc } from "../../lib/api"
import { type VariantDetail, variantErrorMessage } from "./variantFormState"

/** Confirms and soft-deletes one variant; the server refuses the last variant and stale versions. */
export function DeleteVariantDialog({
  productId,
  variant,
}: {
  productId: string
  variant: VariantDetail
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const remove = useMutation({
    mutationFn: () =>
      rpc.admin.products.variants.remove({
        publicId: variant.publicId,
        productPublicId: productId,
        version: variant.version,
      }),
    onSuccess: () => {
      toast.success("Variant deleted")
      setOpen(false)
      // Refresh the product read model; the form above keeps its unsaved edits.
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: productId } }),
      })
    },
    // The server's sentence names the reason (last variant, stale version), so show it as-is.
    onError: (error) => toast.error(variantErrorMessage(error)),
  })

  return (
    <>
      <Button
        size="small"
        variant="danger"
        aria-label={`Delete ${variant.sku}`}
        onClick={() => {
          remove.reset()
          setOpen(true)
        }}
      >
        Delete
      </Button>
      <Prompt open={open} onOpenChange={setOpen}>
        <PromptContent>
          <PromptHeader>
            <PromptTitle>Delete variant?</PromptTitle>
            <PromptDescription>
              Delete {variant.sku} from this product. This cannot be undone here.
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>Cancel</PromptCancel>
            <PromptAction isLoading={remove.isPending} onClick={() => remove.mutate()}>
              Delete
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
