import {
  Button,
  Heading,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { useConditionFields } from "../customFields/useConditionFields"
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "../products/FacetValuesField"
import { useFacetValueOptions } from "../products/facetValueOptions"
import type { CollectionRuleMode, CollectionRuleSelection, RuleCondition } from "./collectionsForm"
import { PRODUCT_FIELDS, RuleConditions } from "./RuleConditions"

const MODES: { value: CollectionRuleMode; label: string }[] = [
  { value: "manual", label: m.manual_pick_products_by_hand() },
  { value: "all", label: m.automatic_rule_based_products_that_fit_everything_below() },
  { value: "any", label: m.automatic_rule_based_products_that_fit_anything_below() },
]

/** Controlled membership editor shared by the create form and the edit screen. */
export function CollectionRuleEditor({
  mode,
  values,
  conditions,
  canWrite,
  onChange,
  onSave,
  pending = false,
  saveLabel = m.save_membership(),
  manualHint = m.turning_a_rule_collection_manual_keeps_its_current(),
}: {
  mode: CollectionRuleMode
  values: FacetValueRef[]
  conditions: RuleCondition[]
  canWrite: boolean
  onChange: (selection: CollectionRuleSelection) => void
  onSave?: () => void
  pending?: boolean
  saveLabel?: string
  manualHint?: string
}) {
  const options = useFacetValueOptions()
  const fields = [...PRODUCT_FIELDS, ...useConditionFields("condition")]
  const invalid =
    mode !== "manual" &&
    (values.length + conditions.length === 0 ||
      conditions.some((condition) => condition.value.trim() === ""))

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h2">{m.membership()}</Heading>
      <Select
        value={mode}
        disabled={!canWrite}
        onValueChange={(value) =>
          onChange({ mode: value as CollectionRuleMode, values, conditions })
        }
      >
        <SelectTrigger aria-label={m.membership()} className="w-full max-w-md">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODES.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {mode === "manual" ? (
        <Hint>{manualHint}</Hint>
      ) : (
        <>
          <RuleConditions
            fields={fields}
            first={fields.find(({ value }) => value === "tag")}
            conditions={conditions}
            disabled={!canWrite}
            onChange={(next) => onChange({ mode, values, conditions: next })}
          />
          <FacetValuesField
            groups={options.groups}
            value={values}
            disabled={!canWrite}
            hint={m.a_variant_matches_with_its_own_and_its()}
            onChange={(next) => onChange({ mode, values: next, conditions })}
          />
        </>
      )}
      {invalid ? (
        <Text size="small" className="text-muted-foreground">
          {m.add_a_condition_with_a_value_or_select()}
        </Text>
      ) : null}
      {canWrite && onSave ? (
        <div>
          <Button
            type="button"
            size="small"
            disabled={invalid}
            isLoading={pending}
            onClick={onSave}
          >
            {saveLabel}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
