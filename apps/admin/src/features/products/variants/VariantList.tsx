import { Checkbox, cn, IconButton } from "@openmers/ui"
import { ChevronDown } from "@openmers/ui/icons"
import type { ReactNode } from "react"
import { Collapse } from "../../../components/Collapse"
import { formatMoney } from "../../../lib/format"
import { m } from "../../../paraglide/messages.js"
import { toMinorUnits } from "../../prices/money"
import type { ProductDetail } from "../productFormState"
import type { useVariantCells } from "../useVariantCells"
import type { VariantGroup } from "../variantGroups"
import { Picture } from "./Picture"
import type { PictureOf } from "./useVariantPictures"

type Variant = ProductDetail["variants"][number]
type Selection = { chosen: ReadonlySet<string>; onSelect: (ids: string[], on: boolean) => void }

function Row({
  url,
  name,
  detail,
  current,
  select,
  label,
  onClick,
  expanded,
  nested,
  children,
}: {
  url: string | null
  name: string
  detail: string
  current?: boolean
  select?: { checked: boolean; onChange: (on: boolean) => void }
  /** Names the checkbox. */
  label: string
  onClick: () => void
  expanded?: boolean
  nested?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        "squircle flex items-center gap-2 rounded-(--radius-item) p-1.5 transition-colors duration-100 hover:bg-muted",
        nested && "ps-4",
        current && "bg-accent hover:bg-accent",
      )}
    >
      {select ? (
        <Checkbox aria-label={label} checked={select.checked} onCheckedChange={select.onChange} />
      ) : null}
      <button
        type="button"
        aria-expanded={expanded}
        aria-current={current || undefined}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-(--radius-inner) text-start outline-ring focus-visible:outline-2"
        onClick={onClick}
      >
        <Picture url={url} />
        <span className="flex min-w-0 flex-1 flex-col text-sm">
          <span className={cn("truncate", !nested && "font-medium")}>{name}</span>
          <span className="text-muted-foreground text-xs">{detail}</span>
        </span>
        {children}
      </button>
    </div>
  )
}

export const Chevron = ({ open }: { open: boolean }) => (
  <ChevronDown
    aria-hidden
    className={cn("size-4 shrink-0 transition-transform duration-200", open && "rotate-180")}
  />
)

export type VariantRowsProps = {
  groups: VariantGroup[]
  /** The variants drawn in each of the groups, in the same order. */
  rowsOf: Variant[][]
  isOpen: (key: string) => boolean
  onToggle: (key: string) => void
  onToggleAll: (open: boolean) => void
  cells: ReturnType<typeof useVariantCells>
  pictureOf: PictureOf
  nameOf: (variant: Variant) => string
  /** Option the groups are made of. */
  groupCode: string | null
  selection?: Selection
  /** What can be done with the selected ones. */
  actions?: ReactNode
  onPick: (variantId: string) => void
}

/** The product's variants beside the open one: groups that open, a picture, price and stock. */
export function VariantList({
  groups,
  rowsOf,
  total,
  isOpen,
  onToggle,
  onToggleAll,
  cells,
  pictureOf,
  nameOf,
  groupCode,
  current,
  selection,
  actions,
  adding,
  onPick,
}: VariantRowsProps & {
  /** How many variants the search found, in closed groups too. */
  total: number
  current: string | undefined
  /** A variant that is not stored yet stands above the others. */
  adding?: { current: boolean; onPick: () => void }
}) {
  const ids = groups.flatMap((group) => group.variants.map((variant) => variant.publicId))
  const named = groups.filter((group) => group.label)
  const allOpen = named.length > 0 && named.every((group) => isOpen(group.key))
  const list = cells.lists.find((item) => item.isDefault) ?? cells.lists[0]

  function detail(variant: Variant): string {
    const amount = list ? toMinorUnits(cells.price(variant.publicId, list), list.currency) : null
    const count = cells.locations.reduce(
      (sum, { publicId }) => sum + (Number(cells.stock(variant.publicId, publicId)) || 0),
      0,
    )
    return [
      list && amount !== null ? formatMoney(amount, list.currency) : null,
      cells.locations.length === 0
        ? null
        : variant.trackInventory
          ? m.count_in_stock({ count })
          : m.not_tracked(),
    ]
      .filter(Boolean)
      .join(" · ")
  }
  const selectOf = (of: string[]) =>
    selection
      ? {
          checked: of.length > 0 && of.every((id) => selection.chosen.has(id)),
          onChange: (on: boolean) => selection.onSelect(of, on),
        }
      : undefined
  const all = selectOf(ids)

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex min-h-9 items-center gap-2 px-1.5 text-sm">
        {all ? (
          <Checkbox
            aria-label={m.select_all_variants()}
            checked={all.checked}
            onCheckedChange={all.onChange}
          />
        ) : null}
        <span className="min-w-0 flex-1 truncate text-subtle">
          {actions ?? m.variants_2({ count: total })}
        </span>
        {named.length > 0 ? (
          <IconButton
            type="button"
            size="small"
            variant="transparent"
            aria-label={allOpen ? m.close_all_groups() : m.open_all_groups()}
            title={allOpen ? m.close_all_groups() : m.open_all_groups()}
            onClick={() => onToggleAll(!allOpen)}
          >
            <Chevron open={allOpen} />
          </IconButton>
        ) : null}
      </div>
      {adding ? (
        <Row
          url={null}
          name={m.new_variant()}
          detail={m.not_saved_yet()}
          current={adding.current}
          label={m.new_variant()}
          onClick={adding.onPick}
        />
      ) : null}
      {groups.map((group, at) => {
        const open = !group.label || isOpen(group.key)
        const rows = (rowsOf[at] ?? []).map((variant) => (
          <Row
            key={variant.publicId}
            url={pictureOf(variant.optionValues)}
            name={nameOf(variant)}
            detail={detail(variant)}
            current={variant.publicId === current}
            select={selectOf([variant.publicId])}
            label={m.select_4({ sku: variant.sku })}
            nested={group.label !== ""}
            onClick={() => onPick(variant.publicId)}
          />
        ))
        if (!group.label) return rows
        return (
          <div key={group.key} className="flex flex-col">
            <Row
              url={pictureOf(groupCode ? [{ option: groupCode, value: group.key }] : [])}
              name={group.label}
              detail={m.variants_2({ count: group.variants.length })}
              select={selectOf(group.variants.map((variant) => variant.publicId))}
              label={m.select_3({ label: group.label })}
              expanded={open}
              onClick={() => onToggle(group.key)}
            >
              <Chevron open={open} />
            </Row>
            <Collapse open={open}>{rows}</Collapse>
          </div>
        )
      })}
    </div>
  )
}
