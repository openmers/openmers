import { type ConditionOp, fieldRef, opsOf } from "@openmers/contract/fieldUses"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import type { FieldDefinition } from "./fieldTypes"

export type ConditionField<Value extends string = string> = {
  value: Value
  label: string
  ops: readonly ConditionOp[]
  /** Missing for what every product has, such as its name. */
  definition?: FieldDefinition
}

/** The shop's fields of products and variants that may be used this way. */
export function useConditionFields(use: "filter" | "condition") {
  const { data } = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  return (data?.items ?? []).flatMap((definition) =>
    definition.rules[use]
      ? [
          {
            value: fieldRef(definition),
            label:
              definition.entity === "variant"
                ? m.field_of_variants({ name: definition.name })
                : definition.name,
            ops: opsOf(definition),
            definition,
          },
        ]
      : [],
  )
}
