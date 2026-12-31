import { Alert, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"

// Leading space: tags are trimmed, so no real tag can collide with the "all" sentinel.
const ALL = " all"
const STATES = ["active", "disabled", "anonymized"] as const
export type CustomerState = (typeof STATES)[number]

const tagsInput = {}

/** Status and tag filters for the customer list; the tag options come from the channel tag list. */
export function CustomerFilters(props: {
  state: CustomerState | undefined
  tag: string | undefined
  onStateChange: (state: CustomerState | undefined) => void
  onTagChange: (tag: string | undefined) => void
}) {
  const tags = useQuery(rpc.admin.customers.tags.list.queryOptions({ input: tagsInput }))
  return (
    <>
      <Select
        size="small"
        value={props.state ?? ALL}
        onValueChange={(value) =>
          props.onStateChange(value === ALL ? undefined : (value as CustomerState))
        }
      >
        <SelectTrigger aria-label={m.status_filter()} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>
            <OptionIcon of="all" />
            {m.all_statuses()}
          </SelectItem>
          {STATES.map((value) => (
            <SelectItem key={value} value={value}>
              <OptionIcon of={value} />
              {statusLabel(value)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        size="small"
        value={props.tag ?? ALL}
        onValueChange={(value) => props.onTagChange(value === ALL ? undefined : value)}
      >
        <SelectTrigger aria-label={m.tag_filter()} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{m.all_tags()}</SelectItem>
          {(tags.data?.items ?? []).map((item) => (
            <SelectItem key={item.tag} value={item.tag}>
              {item.tag}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {tags.error ? (
        <Alert variant="warning" className="w-full">
          {m.could_not_load_tags_for_the_filter()}
        </Alert>
      ) : null}
    </>
  )
}
