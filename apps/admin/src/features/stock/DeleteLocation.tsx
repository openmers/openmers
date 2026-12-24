import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Row action: deletes an empty warehouse; the API says what is still in the way. */
export function DeleteLocation({ location }: { location: { publicId: string; name: string } }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.stock.locations.delete({ publicId: location.publicId }),
    onSuccess: () => {
      toast.success(m.location_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.stock.locations.key() })
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  return (
    <Button
      type="button"
      size="small"
      variant="danger"
      isLoading={remove.isPending}
      onClick={async () => {
        const ok = await prompt({
          title: m.delete_4({ name: location.name }),
          description: m.only_an_empty_location_can_be_deleted_past(),
          confirmText: m.delete(),
        })
        if (ok) remove.mutate()
      }}
    >
      {m.delete()}
    </Button>
  )
}
