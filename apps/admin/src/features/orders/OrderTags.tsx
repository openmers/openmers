import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { TagsProperty } from "../../components/TagsProperty"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Order tags: chips with remove, and a field behind the plus sign. Writes only with `orders:write`. */
export function OrderTags({ id, tags = [] }: { id: string; tags?: string[] }) {
  const { can } = usePermissions()
  const canWrite = can("orders:write")
  const queryClient = useQueryClient()
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.orders.get.key({ input: { id } }),
    })
  const onError = (error: unknown) => toast.error(toApiError(error).message)

  const add = useMutation({
    mutationFn: async (tags: string[]) => {
      for (const tag of tags) await rpc.admin.orders.tags.add({ orderId: id, tag })
    },
    onSettled: invalidate,
  })
  const remove = useMutation({
    mutationFn: (tag: string) => rpc.admin.orders.tags.remove({ orderId: id, tag }),
    onSuccess: invalidate,
    onError,
  })

  return (
    <TagsProperty
      id="orders-tag"
      value={tags}
      inputLabel={m.new_order_tag()}
      placeholder={m.e_g_urgent()}
      maxLength={64}
      error={add.error ? toApiError(add.error).message : null}
      pending={add.isPending || remove.isPending}
      readOnly={!canWrite}
      onAdd={(next) => add.mutateAsync(next)}
      onRemove={(tag) => remove.mutate(tag)}
    />
  )
}
