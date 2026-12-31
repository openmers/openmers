import { Button, toast } from "@openmers/ui"
import { Copy } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Copies the page as a draft with no channels and opens the copy. */
export function DuplicatePageButton({ publicId }: { publicId: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.pages.duplicate({ publicId }),
    onSuccess: (result) => {
      toast.success(m.draft_copy_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.pages.key() })
      void navigate({ to: "/pages/$pageId", params: { pageId: result.publicId } })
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
