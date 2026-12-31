import { Button, toast } from "@openmers/ui"
import { Copy } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Copies the promotion as a disabled one and opens the copy. */
export function DuplicatePromotionButton({ publicId }: { publicId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.promotions.duplicate({ publicId }),
    onSuccess: (result) => {
      toast.success(m.disabled_copy_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.promotions.key() })
      void navigate({ to: "/promotions/$promotionId", params: { promotionId: result.publicId } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={duplicate.isPending}
      onClick={() => duplicate.mutate()}
    >
      <Copy aria-hidden />
      {m.duplicate()}
    </Button>
  )
}
