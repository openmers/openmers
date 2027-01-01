import {
  Checkbox,
  cn,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { Fragment, type ReactNode } from "react"
import { m } from "../../../paraglide/messages.js"
import { PriceInput, StockInput } from "../VariantCells"
import type { VariantGroup } from "../variantGroups"
import { Picture } from "./Picture"
import { isNew } from "./useVariantDrafts"
import { contentsOf } from "./VariantHead"
import { Chevron, type VariantRowsProps } from "./VariantList"

const ROW = "has-aria-expanded:bg-transparent hover:has-aria-expanded:bg-muted"
const CELL = "border-b-0 first:rounded-s-lg last:rounded-e-lg"

/** Picture and name of a row; the whole of it opens the group or the variant. */
function Name(props: {
  url: string | null
  name: string
  detail: string
  nested?: boolean
  expanded?: boolean
  onClick: () => void
}) {
  const { url, name, detail, nested, expanded, onClick } = props
  return (
    <button
      type="button"
      aria-expanded={expanded}
      className={cn(
        "flex w-full min-w-40 cursor-pointer items-center gap-2 rounded-(--radius-inner) text-start outline-ring focus-visible:outline-2",
        nested && "ps-5",
      )}
      onClick={onClick}
    >
      <Picture url={url} />
      <span className="flex min-w-0 flex-col whitespace-normal">
        <span className={cn(!nested && "font-medium")}>{name}</span>
        {detail ? (
          <span className="break-words text-muted-foreground text-xs">{detail}</span>
        ) : null}
      </span>
    </button>
  )
}

/** All variants with their prices and stock, typed in place. */
export function VariantTable({
  groups,
  rowsOf,
  isOpen,
  onToggle,
  onToggleAll,
  cells,
  pictureOf,
  nameOf,
  groupCode,
  selection,
  actions,
  onPick,
}: VariantRowsProps) {
  const named = groups.filter((group) => group.label)
  const allOpen = named.length > 0 && named.every((group) => isOpen(group.key))
  const openAll = allOpen ? m.close_all_groups() : m.open_all_groups()
  const locked = !cells.canPrice || !cells.loaded
  const tick = (ids: string[], label: string) =>
    selection ? (
      <Checkbox
        aria-label={label}
        checked={ids.length > 0 && ids.every((id) => selection.chosen.has(id))}
        onCheckedChange={(on) => selection.onSelect(ids, on)}
      />
    ) : null
  const line = (key: string, box: ReactNode, rest: ReactNode, end?: ReactNode) => (
    <TableRow key={key} className={ROW}>
      {selection ? <TableCell className={CELL}>{box}</TableCell> : null}
      {rest}
      {named.length > 0 ? <TableCell className={cn(CELL, "w-10")}>{end}</TableCell> : null}
    </TableRow>
  )

  function groupRow(group: VariantGroup, open: boolean) {
    const ids = group.variants.map((variant) => variant.publicId)
    const tracked = group.variants.filter((variant) => variant.trackInventory)
    // the stock of a closed group is only read while there are few variants
    const known = tracked.every((variant) => cells.counts(variant.publicId))
    return line(
      group.key,
      tick(ids, m.select_3({ label: group.label })),
      <>
        <TableCell className={CELL}>
          <Name
            url={pictureOf(groupCode ? [{ option: groupCode, value: group.key }] : [])}
            name={group.label}
            detail={m.variants_2({ count: ids.length })}
            expanded={open}
            onClick={() => onToggle(group.key)}
          />
        </TableCell>
        {cells.lists.map((list) => {
          const prices = new Set(ids.map((id) => cells.price(id, list)))
          return (
            <TableCell key={list.publicId} className={cn(CELL, "w-35")}>
              <PriceInput
                plain
                label={m.price_of_all_in({ label: group.label, currency: list.currency })}
                list={list}
                disabled={locked}
                value={prices.size === 1 ? ([...prices][0] ?? "") : ""}
                placeholder={prices.size > 1 ? m.mixed_prices() : undefined}
                onChange={(value) => cells.type(ids, list.publicId, value)}
              />
            </TableCell>
          )
        })}
        {cells.locations.map(({ publicId }) => (
          <TableCell key={publicId} className={cn(CELL, "w-24 text-end")}>
            <span className="pe-2 text-muted-foreground tabular-nums">
              {tracked.length === 0
                ? m.not_tracked()
                : known
                  ? tracked.reduce(
                      (sum, item) => sum + Number(cells.stock(item.publicId, publicId)),
                      0,
                    )
                  : null}
            </span>
          </TableCell>
        ))}
      </>,
      <IconButton
        type="button"
        size="small"
        variant="transparent"
        tabIndex={-1}
        aria-hidden
        onClick={() => onToggle(group.key)}
      >
        <Chevron open={open} />
      </IconButton>,
    )
  }

  const variantRow = (variant: VariantGroup["variants"][number], nested: boolean) =>
    line(
      variant.publicId,
      tick([variant.publicId], m.select_4({ sku: variant.sku })),
      <>
        <TableCell className={CELL}>
          <Name
            url={pictureOf(variant.optionValues)}
            name={nameOf(variant)}
            detail={
              variant.components?.length
                ? contentsOf(variant)
                : isNew(variant.publicId)
                  ? ""
                  : variant.sku
            }
            nested={nested}
            onClick={() => onPick(variant.publicId)}
          />
        </TableCell>
        {cells.lists.map((list) => (
          <TableCell key={list.publicId} className={cn(CELL, "w-35")}>
            <PriceInput
              plain
              label={m.price_of_in({ sku: variant.sku, currency: list.currency })}
              list={list}
              disabled={locked}
              value={cells.price(variant.publicId, list)}
              placeholder={cells.ratePrice(variant.publicId, list)}
              onChange={(value) => cells.type([variant.publicId], list.publicId, value)}
            />
          </TableCell>
        ))}
        {cells.locations.map((location) => (
          <TableCell key={location.publicId} className={cn(CELL, "w-24")}>
            <div className="flex justify-end">
              <StockInput plain cells={cells} variant={variant} location={location} />
            </div>
          </TableCell>
        ))}
      </>,
    )

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {selection ? (
            <TableHeaderCell>
              {tick(
                groups.flatMap((group) => group.variants.map((variant) => variant.publicId)),
                m.select_all_variants(),
              )}
            </TableHeaderCell>
          ) : null}
          <TableHeaderCell>{actions ?? m.variant()}</TableHeaderCell>
          {cells.lists.map((list) => (
            <TableHeaderCell key={list.publicId}>
              {m.price_2({ currency: list.currency })}
            </TableHeaderCell>
          ))}
          {cells.locations.map((location) => (
            <TableHeaderCell key={location.publicId} className="pe-3.5 text-end">
              {m.in_stock_2({
                detail: cells.locations.length > 1 ? ` (${location.name})` : "",
              })}
            </TableHeaderCell>
          ))}
          {named.length > 0 ? (
            <TableHeaderCell className="w-10">
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-label={openAll}
                title={openAll}
                onClick={() => onToggleAll(!allOpen)}
              >
                <Chevron open={allOpen} />
              </IconButton>
            </TableHeaderCell>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((group, at) => {
          const open = !group.label || isOpen(group.key)
          return (
            <Fragment key={group.key}>
              {group.label ? groupRow(group, open) : null}
              {(rowsOf[at] ?? []).map((variant) => variantRow(variant, group.label !== ""))}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}
