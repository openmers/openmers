import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** Row action: deletes an empty warehouse; the API says what is still in the way. */
export function DeleteLocation({ location }: { location: { publicId: string; name: string } }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.stock.locations.delete({ publicId: location.publicId }),
    onSuccess: () => {
      toast.success("Location deleted")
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
          title: `Delete ${location.name}?`,
          description: "Only an empty location can be deleted. Past orders keep its name.",
          confirmText: "Delete",
        })
        if (ok) remove.mutate()
      }}
    >
      Delete
    </Button>
  )
}
