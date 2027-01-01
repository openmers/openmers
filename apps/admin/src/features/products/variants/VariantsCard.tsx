import { Alert, Button, cn, IconButton, Skeleton, Text } from "@openmers/ui"
import { Pencil, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { toApiError } from "../../../lib/apiError"
import { usePermissions } from "../../../lib/permissions"
import { m } from "../../../paraglide/messages.js"
import { useSaveWithPage } from "../pageSaves"
import { type ProductDetail, variantLabel } from "../productFormState"
import { useVariantCells } from "../useVariantCells"
import { ListHead, type VariantView } from "./ListHead"
import { NewVariantHead } from "./NewVariantHead"
import { OptionsBar } from "./OptionsBar"
import { useNewVariant } from "./useNewVariant"
import { useVariantDrafts } from "./useVariantDrafts"
import { flip, useVariantGroups } from "./useVariantGroups"
import { useVariantPictures } from "./useVariantPictures"
import { VariantBulkPanel } from "./VariantBulkPanel"
import { VariantList } from "./VariantList"
import { VariantPanel } from "./VariantPanel"
import { VariantTable } from "./VariantTable"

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

  const cells = useVariantCells(
    variants,
    current && !shown.includes(current) ? [...shown, current] : shown,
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
  const head = (
    <ListHead
      options={options}
      view={view}
      group={list.by}
      q={list.q}
      onView={setView}
      onGroup={list.groupBy}
      onSearch={list.setQ}
    >
      {addVariant}
    </ListHead>
  )
  const foot = (
    <>
      {list.total === 0 ? (
        <Text size="small" className="px-1.5 text-muted-foreground">
          {m.no_variant_matches_the_search()}
        </Text>
      ) : null}
      {list.hidden > 0 ? (
        <Button type="button" size="small" variant="transparent" onClick={list.more}>
          {m.show_more_variants()}
        </Button>
      ) : null}
    </>
  )
  const shared = { product, cells, drafts, taxCategories }
  const table = many && view === "table"

  return (
    <section
      aria-label={m.variants()}
      className="squircle @container rounded-(--radius-card) bg-accent/60"
    >
      <OptionsBar product={product} disabled={!canWrite}>
        {many ? null : addVariant}
      </OptionsBar>
      <div className="squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
        {categories.error ? (
          <div className="p-4 pb-0">
            <Alert variant="error">{toApiError(categories.error).message}</Alert>
          </div>
        ) : null}
        {table ? (
          <div className="flex flex-col gap-3 p-4">
            {head}
            {cells.problem ? (
              <Alert variant="error" data-error="">
                {cells.problem}
              </Alert>
            ) : null}
            <div className="empty:hidden">{bulk ?? editSelected}</div>
            <VariantTable
              groups={list.groups}
              rowsOf={list.rowsOf}
              options={options}
              cells={cells}
              isOpen={list.isOpen}
              onToggle={list.toggle}
              selected={canWrite ? selected : undefined}
              onSelect={select}
              onPick={pick}
            />
            {foot}
          </div>
        ) : (
          <div className="flex flex-col @xl:flex-row">
            {many || added.adding ? (
              <div className="flex shrink-0 flex-col gap-2 border-divider border-b p-3 @xl:w-60 @xl:border-e @xl:border-b-0 @4xl:w-72">
                {head}
                <div className="max-h-80 overflow-y-auto @xl:max-h-200">
                  <VariantList
                    groups={list.groups}
                    rowsOf={list.rowsOf}
                    total={list.total}
                    isOpen={list.isOpen}
                    onToggle={list.toggle}
                    onToggleAll={list.toggleAll}
                    cells={cells}
                    pictureOf={pictureOf}
                    nameOf={(variant) =>
                      variantLabel(
                        variant,
                        options.filter((option) => option.code !== list.by),
                      ) || variant.sku
                    }
                    groupCode={list.by}
                    current={side === "variant" ? current.publicId : undefined}
                    selection={canWrite ? { chosen: selected, onSelect: select } : undefined}
                    actions={editSelected}
                    adding={
                      added.adding
                        ? { current: side === "new", onPick: () => setSide("new") }
                        : undefined
                    }
                    onPick={pick}
                  />
                  {foot}
                </div>
              </div>
            ) : null}
            <div className={cn("min-w-0 flex-1 p-4", !many && "@xl:px-5")}>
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
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
