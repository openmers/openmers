import { Alert, Checkbox, Hint, Label, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

/** The customer groups whose members buy at a contract list's prices. */
export function PriceListGroups({
  value,
  onChange,
}: {
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const id = useId()
  const groups = useQuery(rpc.admin.customers.groups.list.queryOptions({ input: undefined }))
  const commerce = (groups.data?.items ?? []).filter((group) => group.affectsCommerce)
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium text-sm">Customer groups</legend>
      {groups.error ? (
        <Alert variant="error">{toApiError(groups.error).message}</Alert>
      ) : !groups.data ? (
        <Skeleton className="h-8" />
      ) : (
        commerce.map((group) => (
          <div key={group.id} className="flex items-center gap-2">
            <Checkbox
              id={`${id}-${group.id}`}
              checked={value.includes(group.id)}
              onCheckedChange={(checked) =>
                onChange(
                  checked ? [...value, group.id] : value.filter((chosen) => chosen !== group.id),
                )
              }
            />
            <Label htmlFor={`${id}-${group.id}`}>{group.name}</Label>
          </div>
        ))
      )}
      <Hint>
        {groups.data && commerce.length === 0
          ? "No group affects prices yet. Create one under Customers, with “Affects commerce” on."
          : "Signed-in members of these groups see and pay this list's prices. A list with no group is only for the companies that use it."}
      </Hint>
    </fieldset>
  )
}
