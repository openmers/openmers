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
import { Link } from "@tanstack/react-router"
import { useId } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

/** One of the shop's discount codes; a code that is gone since stays visible. */
export function DiscountCodeField({
  value,
  onChange,
}: {
  value: string
  onChange: (code: string) => void
}) {
  const id = useId()
  const promotions = useQuery(rpc.admin.promotions.list.queryOptions({ input: { limit: 100 } }))
  const codes = (promotions.data?.items ?? []).flatMap(({ couponCode, name, enabled }) =>
    couponCode && enabled ? [{ code: couponCode, name }] : [],
  )
  const all =
    value === "" || codes.some(({ code }) => code === value)
      ? codes
      : [{ code: value, name: "" }, ...codes]
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.block_discount_code()}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={m.block_choose_discount()} />
        </SelectTrigger>
        <SelectContent>
          {all.map(({ code, name }) => (
            <SelectItem key={code} value={code}>
              {name && name !== code ? `${code} · ${name}` : code}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Hint>
        {m.block_discount_hint()}{" "}
        <Link to="/promotions" className="underline">
          {m.promotions()}
        </Link>
      </Hint>
    </div>
  )
}
