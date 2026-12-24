import { Button, Label, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Current members in collection order (the storefront's default sort), moved one step at a time. */
export function CollectionMemberOrder({
  collectionPublicId,
  productPublicIds,
  label,
  canWrite,
  onSaved,
}: {
  collectionPublicId: string
  productPublicIds: string[]
  label: (productPublicId: string) => string
  canWrite: boolean
  onSaved: (productPublicIds: string[]) => void
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (input: { productPublicId: string; position: number }) =>
      rpc.admin.collections.reorderProducts({ publicId: collectionPublicId, ...input }),
    onSuccess: (result) => {
      toast.success(m.order_saved())
      onSaved(result.productPublicIds)
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.collections.get.key({ input: { publicId: collectionPublicId } }),
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-2">
      <Label id="collection-members-label">{m.current_members()}</Label>
      {productPublicIds.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_products_in_this_collection()}
        </Text>
      ) : (
        <ol aria-labelledby="collection-members-label" className="flex flex-col gap-2">
          {productPublicIds.map((publicId, index) => {
            const name = label(publicId)
            return (
              <li
                key={publicId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2"
              >
                <Text size="small">{name}</Text>
                {canWrite ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      aria-label={m.move_up({ name })}
                      disabled={index === 0 || mutation.isPending}
                      onClick={() =>
                        mutation.mutate({ productPublicId: publicId, position: index - 1 })
                      }
                    >
                      {m.up()}
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      aria-label={m.move_down({ name })}
                      disabled={index === productPublicIds.length - 1 || mutation.isPending}
                      onClick={() =>
                        mutation.mutate({ productPublicId: publicId, position: index + 1 })
                      }
                    >
                      {m.down()}
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
