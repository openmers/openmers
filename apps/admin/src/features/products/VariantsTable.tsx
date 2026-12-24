import {
  Alert,
  Button,
  Container,
  Heading,
  Skeleton,
  Table,
  TableBody,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { EditOptionsDialog } from "./EditOptionsDialog"
import type { ProductDetail } from "./productFormState"
import { useVariantCells } from "./useVariantCells"
import { VariantBulkDialog } from "./VariantBulkDialog"
import { VariantDialog } from "./VariantDialog"
import { VariantRows } from "./VariantRows"
import { VariantsToolbar } from "./VariantsToolbar"
import { findVariants, groupVariants } from "./variantGroups"

/** Variants shown at a time: each one reads its own stock. */
const STEP = 20
// shortcut: one price request, further variants are reached by searching or on the price list page.
const MAX_SHOWN = 100

/** Variants with their price and stock edited in place; a variant's name opens the rest of it. */
export function VariantsTable({
  product,
}: {
  product: Pick<ProductDetail, "publicId" | "version" | "variants" | "options">
}) {
  const { publicId: productId, variants, options } = product
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const categories = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: canWrite,
  })
  const [q, setQ] = useState("")
  const [group, setGroup] = useState<string | null>(() =>
    options.length > 1 ? (options[0]?.code ?? null) : null,
  )
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [limit, setLimit] = useState(STEP)
  const found = findVariants(variants, options, q)
  const shown = found.slice(0, limit)
  const cells = useVariantCells(shown)
  const { lists, locations, save } = cells
  const many = variants.length > 1
  const chosen = variants.filter((variant) => selected.has(variant.publicId))
  const toggle = (set: ReadonlySet<string>, keys: string[], on: boolean) => {
    const next = new Set(set)
    for (const key of keys) on ? next.add(key) : next.delete(key)
    return next
  }

  // Holds the card's place, so what is below it does not jump.
  if (cells.isLoading) return <Skeleton className="h-56 w-full" />
  const failure = categories.error ?? cells.error
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h3">{m.variants()}</Heading>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            {chosen.length > 0 ? (
              <VariantBulkDialog
                productId={productId}
                variants={chosen}
                taxCategories={categories.data?.items ?? []}
                onDone={() => setSelected(new Set())}
              />
            ) : null}
            <EditOptionsDialog product={product} />
            <VariantDialog
              productId={productId}
              options={options}
              taxCategories={categories.data?.items ?? []}
              disabled={categories.isPending}
            />
          </div>
        ) : null}
      </div>
      {failure || cells.problem ? (
        <Alert variant="error" className="mx-6">
          {failure ? toApiError(failure).message : cells.problem}
        </Alert>
      ) : null}
      {many ? (
        <VariantsToolbar options={options} q={q} group={group} onSearch={setQ} onGroup={setGroup} />
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            {canWrite && many ? <TableHeaderCell /> : null}
            <TableHeaderCell>{m.variant()}</TableHeaderCell>
            {lists.map((list) => (
              <TableHeaderCell key={list.publicId}>
                {m.price_2({ currency: list.currency })}
              </TableHeaderCell>
            ))}
            {locations.map((location) => (
              <TableHeaderCell key={location.publicId}>
                {m.in_stock_2({ detail: locations.length > 1 ? ` (${location.name})` : "" })}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groupVariants(shown, options, group).map((item) => (
            <VariantRows
              key={item.key}
              productId={productId}
              group={item}
              options={options}
              cells={cells}
              open={!closed.has(item.key)}
              onToggle={() => setClosed(toggle(closed, [item.key], !closed.has(item.key)))}
              selected={canWrite && many ? selected : undefined}
              onSelect={(ids, on) => setSelected(toggle(selected, ids, on))}
            />
          ))}
        </TableBody>
      </Table>
      {found.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_variant_matches_the_search()}
        </Text>
      ) : null}
      <div className="flex justify-end gap-2">
        {found.length > limit && limit < MAX_SHOWN ? (
          <Button type="button" variant="secondary" onClick={() => setLimit(limit + STEP)}>
            {m.show_more_variants()}
          </Button>
        ) : null}
        {(cells.canPrice && lists.length > 0) || (cells.canStock && locations.length > 0) ? (
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!cells.dirty || !cells.loaded}
            onClick={() => save.mutate()}
          >
            {m.save_prices_and_stock()}
          </Button>
        ) : null}
      </div>
    </Container>
  )
}
