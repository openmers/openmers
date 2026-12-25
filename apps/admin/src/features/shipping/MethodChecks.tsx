import { Checkbox, Hint, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { useMethodNames } from "./useDeliverySettings"

/** The shipping methods a rule changes. */
export function MethodChecks({
  value,
  onChange,
}: {
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const methods = useMethodNames()
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{m.shipping_methods()}</legend>
      {methods.data?.items.map(({ publicId, name }) => (
        <div key={publicId} className="flex items-center gap-2">
          <Checkbox
            id={`method-${publicId}`}
            checked={value.includes(publicId)}
            onCheckedChange={(on) =>
              onChange(on === true ? [...value, publicId] : value.filter((id) => id !== publicId))
            }
          />
          <Label htmlFor={`method-${publicId}`}>{name}</Label>
        </div>
      ))}
      {methods.data?.items.length === 0 ? <Hint>{m.no_shipping_methods()}</Hint> : null}
    </fieldset>
  )
}
