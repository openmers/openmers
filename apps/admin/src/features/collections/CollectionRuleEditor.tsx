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
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "../products/FacetValuesField"
import { useFacetValueOptions } from "../products/facetValueOptions"
import type { CollectionRuleMode, CollectionRuleSelection, RuleCondition } from "./collectionsForm"
import { RuleConditions } from "./RuleConditions"

const MODES: { value: CollectionRuleMode; label: string }[] = [
  { value: "manual", label: "Manual: pick products by hand" },
  { value: "all", label: "Automatic (rule-based): products that fit everything below" },
  { value: "any", label: "Automatic (rule-based): products that fit anything below" },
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
  saveLabel = "Save membership",
  manualHint = "Turning a rule collection manual keeps its current products.",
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
  const invalid =
    mode !== "manual" &&
    (values.length + conditions.length === 0 ||
      conditions.some((condition) => condition.value.trim() === ""))

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h2">Membership</Heading>
      <Select
        value={mode}
        disabled={!canWrite}
        onValueChange={(value) =>
          onChange({ mode: value as CollectionRuleMode, values, conditions })
        }
      >
        <SelectTrigger aria-label="Membership" className="w-full max-w-md">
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
            conditions={conditions}
            disabled={!canWrite}
            onChange={(next) => onChange({ mode, values, conditions: next })}
          />
          <FacetValuesField
            groups={options.groups}
            value={values}
            disabled={!canWrite}
            hint="A variant matches with its own and its product's values."
            onChange={(next) => onChange({ mode, values: next, conditions })}
          />
        </>
      )}
      {invalid ? (
        <Text size="small" className="text-muted-foreground">
          Add a condition with a value or select a facet value.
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
