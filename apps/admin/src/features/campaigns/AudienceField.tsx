import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const EVERYBODY = "everybody"

/** Who gets the campaign, with how many people that is right now. */
export function AudienceField({
  value,
  onChange,
}: {
  value: string | null
  onChange: (group: string | null) => void
}) {
  const manual = useQuery(rpc.admin.customers.groups.list.queryOptions())
  const smart = useQuery(rpc.admin.customers.groups.smartList.queryOptions())
  const groups = [...(manual.data?.items ?? []), ...(smart.data?.items ?? [])]
  const reach = useQuery(rpc.admin.campaigns.audience.queryOptions({ input: { group: value } }))
  const count = reach.data?.count
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="campaign-audience">{m.to()}</Label>
      <Select
        value={value ?? EVERYBODY}
        onValueChange={(next) => onChange(next === EVERYBODY ? null : next)}
      >
        <SelectTrigger id="campaign-audience">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EVERYBODY}>{m.all_e_mail_subscribers()}</SelectItem>
          {groups.map((group) => (
            <SelectItem key={group.id} value={group.id}>
              {group.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {reach.error ? (
        <Hint variant="error">{toApiError(reach.error).message}</Hint>
      ) : (
        <Hint>
          {m.only_customers_who_agreed_to_marketing_e_mail({
            count: count === undefined ? m.counting() : m.customers_now({ count }),
          })}
        </Hint>
      )}
    </div>
  )
}
