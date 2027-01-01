import { Hint, Input, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { ChoicesField } from "./ChoicesField"
import type { FieldForm } from "./fieldForm"
import { kindParts, ONE_ONLY } from "./fieldKinds"
import { limitLabel } from "./fieldTypes"

type Props = { form: FieldForm; onChange: (patch: Partial<FieldForm>) => void }

/** Whether this type has anything to limit. */
export function hasRules({ kind, list }: FieldForm): boolean {
  const { type } = kindParts(kind)
  return (
    (list && !ONE_ONLY.has(kind)) || limitLabel(type) !== null || type === "url" || type === "link"
  )
}

/** What a value has to be like; each type asks only for what it knows. */
export function FieldRulesForm({ form, onChange }: Props) {
  const { kind } = form
  const { type } = kindParts(kind)
  const limit = kind === "choices" ? null : limitLabel(type)
  const limitType = type === "date" ? "date" : type === "dateTime" ? "datetime-local" : "number"
  const number = (
    name: "min" | "max" | "fewest" | "most" | "precision",
    label: string,
    props: { type?: string; min?: number; max?: number; step?: number | "any" } = {},
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`field-${name}`}>{label}</Label>
      <Input
        id={`field-${name}`}
        type="number"
        value={form[name]}
        onChange={(event) => onChange({ [name]: event.target.value })}
        {...props}
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {kind === "choices" ? (
        <ChoicesField value={form.choices} onChange={(choices) => onChange({ choices })} />
      ) : null}
      {limit ? (
        <div className="grid grid-cols-2 gap-3">
          {number("min", limit.min, { type: limitType, step: "any" })}
          {number("max", limit.max, { type: limitType, step: "any" })}
        </div>
      ) : null}
      {type === "decimal" ? number("precision", m.most_decimals(), { min: 0, max: 9 }) : null}
      {kind === "text" || kind === "id" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-pattern">{m.pattern()}</Label>
          <Input
            id="field-pattern"
            maxLength={200}
            aria-describedby="field-pattern-hint"
            value={form.pattern}
            onChange={(event) => onChange({ pattern: event.target.value })}
          />
          <Hint id="field-pattern-hint">{m.pattern_hint()}</Hint>
        </div>
      ) : null}
      {type === "url" || type === "link" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="field-domains">{m.allowed_sites()}</Label>
          <Input
            id="field-domains"
            placeholder="example.com"
            aria-describedby="field-domains-hint"
            value={form.domains}
            onChange={(event) => onChange({ domains: event.target.value })}
          />
          <Hint id="field-domains-hint">{m.allowed_sites_hint()}</Hint>
        </div>
      ) : null}
      {form.list && !ONE_ONLY.has(kind) ? (
        <div className="grid grid-cols-2 gap-3">
          {number("fewest", m.fewest_entries(), { min: 1, max: 100 })}
          {number("most", m.most_entries(), { min: 1, max: 100 })}
        </div>
      ) : null}
    </div>
  )
}
