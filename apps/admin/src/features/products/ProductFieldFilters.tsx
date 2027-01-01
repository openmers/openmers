import { Badge, Button, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"
import { ListFilter } from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import type { RuleCondition } from "../collections/collectionsForm"
import { RuleConditions } from "../collections/RuleConditions"
import { useConditionFields } from "../customFields/useConditionFields"

/** Filters on the shop's own fields; one without a value waits until it has one. */
export function useFieldFilters() {
  const fields = useConditionFields("filter")
  const [conditions, setConditions] = useState<RuleCondition[]>([])
  const active = conditions.flatMap(({ field, op, value }) => {
    const known = fields.find((item) => item.value === field)
    return known && value.trim() ? [{ field: known.value, op, value: value.trim() }] : []
  })
  return { fields, conditions, active, setConditions }
}

/** What a saved view kept; anything else counts as no filter. */
export function readFieldFilters(saved: string | undefined): RuleCondition[] {
  try {
    const parsed: unknown = JSON.parse(saved ?? "[]")
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Opens the filters by custom field; missing until a field allows it. */
export function ProductFieldFilters({
  fields,
  conditions,
  active,
  onChange,
}: Omit<ReturnType<typeof useFieldFilters>, "setConditions"> & {
  onChange: (conditions: RuleCondition[]) => void
}) {
  if (fields.length === 0) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" size="small" variant="secondary">
          <ListFilter aria-hidden />
          {m.filter_by_field()}
          {active.length > 0 ? <Badge>{active.length}</Badge> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-md max-w-full p-3">
        <RuleConditions
          fields={fields}
          conditions={conditions}
          label={m.filter_by_field()}
          addLabel={m.add_filter()}
          max={10}
          disabled={false}
          onChange={onChange}
        />
      </PopoverContent>
    </Popover>
  )
}
