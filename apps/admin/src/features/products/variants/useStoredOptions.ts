import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../../lib/api"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import type { OptionDraft } from "../productOptionsForm"
import { variantErrorMessage } from "../variantFormState"

/** Writes the options of a stored product at once, with the variants they call for. */
export function useStoredOptions({
  publicId,
  version,
}: Pick<ProductDetail, "publicId" | "version">) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (input: { options: OptionDraft[]; createMissing: boolean }) =>
      rpc.admin.products.setOptions({ publicId, version, ...input }),
    onSuccess: ({ created }) =>
      toast.success(created > 0 ? m.options_saved_variants_added({ created }) : m.options_saved()),
    // Also after a failure: some of the new variants may exist by then.
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() }),
  })
  return {
    pending: save.isPending,
    save: (options: OptionDraft[], createMissing: boolean): Promise<string | null> =>
      save.mutateAsync({ options, createMissing }).then(() => null, variantErrorMessage),
  }
}
