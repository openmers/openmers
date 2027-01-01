import { Alert, Button, Checkbox, Hint, IconButton, Label, Skeleton } from "@openmers/ui"
import { Pencil, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { toApiError } from "../../../lib/apiError"
import { usePermissions } from "../../../lib/permissions"
import { m } from "../../../paraglide/messages.js"
import { useSaveWithPage } from "../pageSaves"
import type { ProductDetail } from "../productFormState"
import { toDrafts } from "../productOptionsForm"
import { useVariantCells } from "../useVariantCells"
import type { VariantView } from "./ListHead"
import { NewVariantHead } from "./NewVariantHead"
import { OptionsBar } from "./OptionsBar"
import { useNewVariant } from "./useNewVariant"
import { useStoredOptions } from "./useStoredOptions"
import { useVariantDrafts } from "./useVariantDrafts"
import { flip, STEP, useVariantGroups } from "./useVariantGroups"
import { useVariantPictures } from "./useVariantPictures"
import { VariantBulkPanel } from "./VariantBulkPanel"
import { VariantPanel } from "./VariantPanel"
import { VariantsBody } from "./VariantsBody"

/** The product's options, its variants, and everything about the one that is open. */
export function VariantsCard({ product }: { product: ProductDetail }) {
  const { publicId: productId, variants, options } = product
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const navigate = useNavigate()
  const asked = useSearch({ strict: false }).variant
  const categories = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: canWrite,
  })
  const stored = useStoredOptions(product)
  const [createMissing, setCreateMissing] = useState(true)
  const [view, setView] = useState<VariantView>("details")
  const [side, setSide] = useState<"variant" | "new" | "bulk">("variant")
  const current = variants.find((variant) => variant.publicId === asked) ?? variants[0]
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const list = useVariantGroups(product, current)
  const { shown } = list
  const many = variants.length > 1
  const pick = (variant: string) => {
    setView("details")
    setSide("variant")
    void navigate({
      to: ".",
      search: (now: Record<string, unknown>) => ({ ...now, variant }),
      replace: true,
      resetScroll: false,
    })
  }

  // the table adds up the stock of closed groups too
  const counted = view === "table" && variants.length <= STEP ? variants : shown
  const cells = useVariantCells(
    variants,
    current && !counted.includes(current) ? [...counted, current] : counted,
  )
  const drafts = useVariantDrafts(product, pick)
  const pictureOf = useVariantPictures(product)
  // details first: stock can only be counted once the variant is tracked
  useSaveWithPage("variants:1", drafts.save)
  useSaveWithPage("variants:2", cells.save)
  const added = useNewVariant({ product, drafts, cells, onAdded: pick })
  useSaveWithPage("variants:3", added.save)

  // Holds the card's place, so what is below it does not jump.
  if (cells.isLoading || !current) return <Skeleton className="h-96 w-full" />
  const chosen = variants.filter((variant) => selected.has(variant.publicId))
  const taxCategories = categories.data?.items ?? [
    // without the list a variant's own category is still shown
    ...new Map(variants.map(({ taxCategoryCode: code }) => [code, { code, name: code }])).values(),
  ]
  const select = (ids: string[], on: boolean) => setSelected(flip(selected, ids, on))
  const chosenValues = Object.entries(added.chosen).map(([option, value]) => ({ option, value }))
  const addVariant = canWrite ? (
    <IconButton
      type="button"
      size="small"
      variant="transparent"
      aria-label={m.add_variant()}
      title={m.add_variant()}
      disabled={categories.isPending}
      onClick={() => {
        added.start()
        setView("details")
        setSide("new")
      }}
    >
      <Plus aria-hidden />
    </IconButton>
  ) : null
  const editSelected =
    chosen.length > 0 ? (
      <Button type="button" size="small" variant="secondary" onClick={() => setSide("bulk")}>
        <Pencil aria-hidden />
        {m.edit_selected({ count: chosen.length })}
      </Button>
    ) : undefined
  const bulk =
    side === "bulk" && chosen.length > 0 ? (
      <VariantBulkPanel
        productId={productId}
        variants={chosen}
        taxCategories={taxCategories}
        onClose={() => setSide("variant")}
        onDone={() => {
          setSelected(new Set())
          setSide("variant")
        }}
      />
    ) : null
  const shared = { product, cells, drafts, taxCategories }
  return (
    <section
      aria-label={m.variants()}
      className="squircle @container rounded-(--radius-card) bg-accent/60"
    >
      <OptionsBar
        options={toDrafts(options)}
        pending={stored.pending}
        disabled={!canWrite}
        onSave={(next) => stored.save(next, createMissing)}
        note={(isNew) => (
          <>
            <div className="flex items-start gap-2">
              <Checkbox
                id="create-missing"
                checked={createMissing}
                onCheckedChange={setCreateMissing}
              />
              <Label htmlFor="create-missing">
                {m.add_a_variant_for_every_missing_combination_at()}
              </Label>
            </div>
            {isNew ? <Hint>{m.existing_variants_get_the_first_value_of_a()}</Hint> : null}
          </>
        )}
      >
        {many ? null : addVariant}
      </OptionsBar>
      <div className="squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
        {categories.error ? (
          <div className="p-4 pb-0">
            <Alert variant="error">{toApiError(categories.error).message}</Alert>
          </div>
        ) : null}
        <VariantsBody
          options={options}
          list={list}
          cells={cells}
          pictureOf={pictureOf}
          view={view}
          onView={setView}
          many={many}
          current={side === "variant" ? current.publicId : undefined}
          selection={canWrite ? { chosen: selected, onSelect: select } : undefined}
          actions={editSelected}
          adding={
            added.adding ? { current: side === "new", onPick: () => setSide("new") } : undefined
          }
          add={addVariant}
          bulk={bulk}
          onPick={pick}
        >
          {bulk ??
            (side === "new" && added.adding && added.blank ? (
              <VariantPanel
                key="new"
                {...shared}
                variant={added.blank}
                url={null}
                disabled={false}
                locked={!added.ready}
                head={
                  <NewVariantHead
                    added={added}
                    url={chosenValues.length > 0 ? pictureOf(chosenValues) : null}
                  />
                }
              />
            ) : (
              <VariantPanel
                key={current.publicId}
                {...shared}
                variant={current}
                url={pictureOf(current.optionValues)}
                disabled={!canWrite}
              />
            ))}
        </VariantsBody>
      </div>
    </section>
  )
}
