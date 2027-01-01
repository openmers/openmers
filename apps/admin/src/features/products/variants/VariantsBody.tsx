import { Alert, Button, cn, Text } from "@openmers/ui"
import type { ReactNode } from "react"
import { m } from "../../../paraglide/messages.js"
import { type ProductDetail, variantLabel } from "../productFormState"
import type { useVariantCells } from "../useVariantCells"
import { ListHead, type VariantView } from "./ListHead"
import type { useVariantGroups } from "./useVariantGroups"
import type { PictureOf } from "./useVariantPictures"
import { VariantList, type VariantRowsProps } from "./VariantList"
import { VariantTable } from "./VariantTable"

/** The variants as a table, or as a list with the chosen one beside it. */
export function VariantsBody({
  options,
  list,
  cells,
  pictureOf,
  view,
  onView,
  many,
  current,
  selection,
  actions,
  adding,
  add,
  bulk,
  onPick,
  children,
}: {
  options: ProductDetail["options"]
  list: ReturnType<typeof useVariantGroups>
  cells: ReturnType<typeof useVariantCells>
  pictureOf: PictureOf
  view: VariantView
  onView: (view: VariantView) => void
  /** There is something to choose from. */
  many: boolean
  current: string | undefined
  selection?: VariantRowsProps["selection"]
  actions?: ReactNode
  adding?: { current: boolean; onPick: () => void }
  /** What adds a variant. */
  add?: ReactNode
  /** Above the table, for the selected ones. */
  bulk?: ReactNode
  onPick: (variantId: string) => void
  /** The chosen variant. */
  children: ReactNode
}) {
  const head = (
    <ListHead
      options={options}
      view={view}
      group={list.by}
      q={list.q}
      onView={onView}
      onGroup={list.groupBy}
      onSearch={list.setQ}
    >
      {add}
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
  const named = options.filter((option) => option.code !== list.by)
  const rows = {
    groups: list.groups,
    rowsOf: list.rowsOf,
    isOpen: list.isOpen,
    onToggle: list.toggle,
    onToggleAll: list.toggleAll,
    cells,
    pictureOf,
    nameOf: (variant: ProductDetail["variants"][number]) =>
      variantLabel(variant, named) || variant.sku,
    groupCode: list.by,
    selection,
    actions,
    onPick,
  }
  if (many && view === "table") {
    return (
      <div className="flex flex-col gap-3 p-4">
        {head}
        {cells.problem ? (
          <Alert variant="error" data-error="">
            {cells.problem}
          </Alert>
        ) : null}
        {bulk}
        <VariantTable {...rows} />
        {foot}
      </div>
    )
  }
  return (
    <div className="flex flex-col @xl:flex-row">
      {many || adding ? (
        <div className="flex shrink-0 flex-col gap-2 border-divider border-b p-3 @xl:w-60 @xl:border-e @xl:border-b-0 @4xl:w-72">
          {head}
          <div className="max-h-80 overflow-y-auto @xl:max-h-200">
            <VariantList {...rows} total={list.total} current={current} adding={adding} />
            {foot}
          </div>
        </div>
      ) : null}
      <div className={cn("min-w-0 flex-1 p-4", !many && "@xl:px-5")}>{children}</div>
    </div>
  )
}
