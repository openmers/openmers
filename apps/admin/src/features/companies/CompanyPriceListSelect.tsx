import { Alert, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const NO_PRICE_LIST = "__none__"

/** Picks one of the channel's price lists for a company; `""` means no company price list. */
export function CompanyPriceListSelect({
  id,
  value,
  disabled,
  onValueChange,
}: {
  id: string
  value: string
  disabled?: boolean
  onValueChange: (value: string) => void
}) {
  const priceLists = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))
  return (
    <>
      {priceLists.error ? (
        <Alert variant="error">{toApiError(priceLists.error).message}</Alert>
      ) : null}
      <Select
        value={value === "" ? NO_PRICE_LIST : value}
        disabled={disabled}
        onValueChange={(next) => onValueChange(next === NO_PRICE_LIST ? "" : next)}
      >
        <SelectTrigger id={id} aria-label={m.price_list()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_PRICE_LIST}>{m.no_price_list()}</SelectItem>
          {(priceLists.data ?? []).map((list) => (
            <SelectItem key={list.publicId} value={list.publicId}>
              {list.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}
