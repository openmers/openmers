import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { TagsProperty } from "../../components/TagsProperty"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Customer tags: chips with remove, and a field behind the plus sign. Writes only with `customers:write`. */
export function CustomerTags({
  id,
  tags,
  readOnly = false,
}: {
  id: string
  tags: string[]
  readOnly?: boolean
}) {
  const { can } = usePermissions()
  const canWrite = can("customers:write") && !readOnly
  const queryClient = useQueryClient()
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.customers.get.key({ input: { id } }),
    })
  const onError = (error: unknown) => toast.error(toApiError(error).message)

  const add = useMutation({
    mutationFn: async (tags: string[]) => {
      for (const tag of tags) await rpc.admin.customers.tags.add({ customerId: id, tag })
    },
    onSettled: invalidate,
  })
  const remove = useMutation({
    mutationFn: (tag: string) => rpc.admin.customers.tags.remove({ customerId: id, tag }),
    onSuccess: invalidate,
    onError,
  })

  return (
    <TagsProperty
      id="customers-tag"
      value={tags}
      inputLabel={m.new_tag()}
      placeholder={m.e_g_vip()}
      maxLength={40}
      error={add.error ? toApiError(add.error).message : null}
      pending={add.isPending || remove.isPending}
      readOnly={!canWrite}
      onAdd={(next) => add.mutateAsync(next)}
      onRemove={(tag) => remove.mutate(tag)}
    />
  )
}
