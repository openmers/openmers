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
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "../products/FacetValuesField"
import { useFacetValueOptions } from "../products/facetValueOptions"
import type { CollectionDetail } from "./collectionsForm"

type Mode = "manual" | "all" | "any"
type Rule = CollectionDetail["rule"]

const MODES: { value: Mode; label: string }[] = [
  { value: "manual", label: "Manual: pick products by hand" },
  { value: "all", label: "Rule: products with all selected values" },
  { value: "any", label: "Rule: products with any selected value" },
]

/** Switches between manual and facet-rule membership; a rule keeps members up to date in the background. */
export function CollectionRuleEditor({
  collection,
  canWrite,
  onSaved,
}: {
  collection: CollectionDetail
  canWrite: boolean
  onSaved: (version: number, rule: Rule) => void
}) {
  const options = useFacetValueOptions()
  const [mode, setMode] = useState<Mode>(collection.rule?.match ?? "manual")
  const [values, setValues] = useState<FacetValueRef[]>(() => [...(collection.rule?.values ?? [])])
  const save = useMutation({
    mutationFn: async () => {
      const rule = mode === "manual" ? null : { match: mode, values }
      const result = await rpc.admin.collections.update({
        publicId: collection.publicId,
        version: collection.version,
        patch: {},
        rule,
      })
      return { version: result.version, rule }
    },
    onSuccess: ({ version, rule }) => {
      toast.success(rule ? "Rule saved; members update shortly" : "Collection is manual")
      onSaved(version, rule)
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const invalid = mode !== "manual" && values.length === 0

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h2">Membership</Heading>
      <Select value={mode} disabled={!canWrite} onValueChange={(value) => setMode(value as Mode)}>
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
        <Hint>Turning a rule collection manual keeps its current products.</Hint>
      ) : (
        <FacetValuesField
          groups={options.groups}
          value={values}
          disabled={!canWrite}
          hint="A variant matches with its own and its product's values."
          onChange={setValues}
        />
      )}
      {invalid ? (
        <Text size="small" className="text-muted-foreground">
          Select at least one facet value.
        </Text>
      ) : null}
      {canWrite ? (
        <div>
          <Button
            type="button"
            size="small"
            disabled={invalid}
            isLoading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save membership
          </Button>
        </div>
      ) : null}
    </div>
  )
}
