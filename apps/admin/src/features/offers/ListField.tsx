import { Button, Hint, Text } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { RemoveButton } from "../../components/RemoveButton"
import { ConfigFields } from "./ConfigFields"
import type { OfferField } from "./fields"
import type { Config } from "./fields/types"

/** What a row says itself, to tell it from the others. */
const titleOf = ({ label, title, heading, text }: Config) =>
  String(label || title || heading || text || "")

/** Rows of the same few settings, such as the rewards of a cart. */
export function ListField({
  field,
  value,
  root,
  onChange,
}: {
  field: OfferField & { type: "list" }
  value: Config[]
  root: Config
  onChange: (value: Config[]) => void
}) {
  const { label, hint, fields, add, start, max } = field
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-medium text-sm">{label}</legend>
      {hint ? <Hint>{hint}</Hint> : null}
      {value.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own and stay in order
        <div key={index} className="flex flex-col gap-3 border-b border-border pb-4">
          <div className="flex items-center justify-between gap-3">
            <Text size="small" weight="plus">
              {index + 1}. {titleOf(row)}
            </Text>
            <RemoveButton
              name={titleOf(row) || String(index + 1)}
              onClick={() => onChange(value.filter((_, other) => other !== index))}
            />
          </div>
          <ConfigFields
            fields={fields}
            config={row}
            root={root}
            onSet={(key, next) =>
              onChange(
                value.map((item, other) => (other === index ? { ...item, [key]: next } : item)),
              )
            }
          />
        </div>
      ))}
      {value.length < max ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => onChange([...value, start])}
        >
          <Plus aria-hidden />
          {add}
        </Button>
      ) : null}
    </fieldset>
  )
}
