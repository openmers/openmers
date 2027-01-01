import { Alert, Button, cn, Skeleton, Text } from "@openmers/ui"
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
import { VariantBulkDialog } from "../VariantBulkDialog"
import { VariantDialog } from "../VariantDialog"
import { findVariants, groupVariants } from "../variantGroups"
import { ListHead, type VariantView } from "./ListHead"
import { OptionsBar } from "./OptionsBar"
import { useVariantDrafts } from "./useVariantDrafts"
import { useVariantPictures } from "./useVariantPictures"
import { VariantList } from "./VariantList"
import { VariantPanel } from "./VariantPanel"
import { VariantTable } from "./VariantTable"

/** Variants shown at a time: each one reads its own stock. */
const STEP = 50

const flip = (set: ReadonlySet<string>, keys: string[], on: boolean) => {
  const next = new Set(set)
  for (const key of keys) on ? next.add(key) : next.delete(key)
  return next
}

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
  const [q, setQ] = useState("")
  const [group, setGroup] = useState<string | null>(() =>
    options.length > 1 ? (options[0]?.code ?? null) : null,
  )
  const current = variants.find((variant) => variant.publicId === asked) ?? variants[0]
  const groupOf = (code: string | null) =>
    current?.optionValues.find((entry) => entry.option === code)?.value
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([groupOf(group) ?? ""]))
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [limit, setLimit] = useState(STEP)

  const found = findVariants(variants, options, q)
  const searching = q.trim() !== ""
  // an option that was removed meanwhile groups nothing
  const groupCode = options.some((option) => option.code === group) ? group : null
  const isOpen = (key: string) => searching || open.has(key)
  let room = limit
  const all = groupVariants(found, options, groupCode)
  const rowsOf = all.map((item) => {
    const rows = !item.label || isOpen(item.key) ? item.variants.slice(0, room) : []
    room -= rows.length
    return rows
  })
  const shown = rowsOf.flat()
  const hidden =
    all.reduce(
      (sum, item) => sum + (!item.label || isOpen(item.key) ? item.variants.length : 0),
      0,
    ) - shown.length
  const many = variants.length > 1
  const pick = (variant: string) => {
    setView("details")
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

  // Holds the card's place, so what is below it does not jump.
  if (cells.isLoading || !current) return <Skeleton className="h-96 w-full" />
  const chosen = variants.filter((variant) => selected.has(variant.publicId))
  const taxCategories = categories.data?.items ?? [
    // without the list a variant's own category is still shown
    ...new Map(variants.map(({ taxCategoryCode: code }) => [code, { code, name: code }])).values(),
  ]
  const select = (ids: string[], on: boolean) => setSelected(flip(selected, ids, on))
  const toggle = (key: string) => setOpen(flip(open, [key], !open.has(key)))
  const bulk =
    chosen.length > 0 ? (
      <VariantBulkDialog
        productId={productId}
        variants={chosen}
        taxCategories={taxCategories}
        onDone={() => setSelected(new Set())}
      />
    ) : undefined
  const addVariant = canWrite ? (
    <VariantDialog
      productId={productId}
      options={options}
      taxCategories={taxCategories}
      disabled={categories.isPending}
    />
  ) : null
  const head = (
    <ListHead
      options={options}
      view={view}
      group={groupCode}
      q={q}
      onView={setView}
      onGroup={(code) => {
        setGroup(code)
        setOpen(new Set([groupOf(code) ?? ""]))
      }}
      onSearch={setQ}
    >
      {addVariant}
    </ListHead>
  )
  const foot = (
    <>
      {found.length === 0 ? (
        <Text size="small" className="px-1.5 text-muted-foreground">
          {m.no_variant_matches_the_search()}
        </Text>
      ) : null}
      {hidden > 0 ? (
        <Button
          type="button"
          size="small"
          variant="transparent"
          onClick={() => setLimit(limit + STEP)}
        >
          {m.show_more_variants()}
        </Button>
      ) : null}
    </>
  )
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
            {bulk}
            <VariantTable
              groups={all}
              rowsOf={rowsOf}
              options={options}
              cells={cells}
              isOpen={isOpen}
              onToggle={toggle}
              selected={canWrite ? selected : undefined}
              onSelect={select}
              onPick={pick}
            />
            {foot}
          </div>
        ) : (
          <div className="flex flex-col @xl:flex-row">
            {many ? (
              <div className="flex shrink-0 flex-col gap-2 border-divider border-b p-3 @xl:w-60 @xl:border-e @xl:border-b-0 @4xl:w-72">
                {head}
                <div className="max-h-80 overflow-y-auto @xl:max-h-200">
                  <VariantList
                    groups={all}
                    rowsOf={rowsOf}
                    total={found.length}
                    isOpen={isOpen}
                    onToggle={toggle}
                    onToggleAll={(on) => setOpen(new Set(on ? all.map((item) => item.key) : []))}
                    cells={cells}
                    pictureOf={pictureOf}
                    nameOf={(variant) =>
                      variantLabel(
                        variant,
                        options.filter((option) => option.code !== groupCode),
                      ) || variant.sku
                    }
                    groupCode={groupCode}
                    current={current.publicId}
                    selection={canWrite ? { chosen: selected, onSelect: select } : undefined}
                    actions={bulk}
                    onPick={pick}
                  />
                  {foot}
                </div>
              </div>
            ) : null}
            <div className={cn("min-w-0 flex-1 p-4", !many && "@xl:px-5")}>
              <VariantPanel
                product={product}
                variant={current}
                cells={cells}
                drafts={drafts}
                url={pictureOf(current.optionValues)}
                taxCategories={taxCategories}
                disabled={!canWrite}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
