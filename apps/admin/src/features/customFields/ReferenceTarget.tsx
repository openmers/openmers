import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { targetLabel } from "./fieldTypes"

/** What a reference field points at: a built-in kind of record or one of the shop's content types. */
export function ReferenceTarget({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const types = useQuery(rpc.admin.contentTypes.list.queryOptions())
  const options = [
    ...Object.entries(targetLabel),
    ...(types.data?.items.map((type) => [type.id, type.name] as const) ?? []),
  ]
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="field-to">{m.points_at()}</Label>
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger id="field-to">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([id, label]) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
