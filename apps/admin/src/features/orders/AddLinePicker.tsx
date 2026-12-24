import { Alert, Button, Hint, Input, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { AmendmentAddition } from "./amendment"

type VariantRow = {
  publicId: string
  sku: string
  productName: string
  variantName: string
}

const SEARCH_LIMIT = 8

/**
 * Variant search for the order panels. It searches every variant sold in the channel by SKU or
 * product name and turns a pick into an `add` edit the shared preview/confirm flow validates.
 */
export function AddLinePicker({
  additions,
  disabled,
  onChange,
}: {
  additions: readonly AmendmentAddition[]
  disabled: boolean
  onChange: (next: AmendmentAddition[]) => void
}) {
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.orders.searchVariants.queryOptions({
      input: { limit: SEARCH_LIMIT, q: q.trim() },
    }),
    enabled: q.trim().length > 0,
  })
  const chosen = new Set(additions.map((addition) => addition.variantId))
  const results = (query.data?.items ?? []).filter((row) => !chosen.has(row.publicId))
  const select = (row: VariantRow) => {
    if (chosen.has(row.publicId)) return
    onChange([
      ...additions,
      {
        variantId: row.publicId,
        name: row.variantName ? `${row.productName} · ${row.variantName}` : row.productName,
        sku: row.sku,
        quantity: 1,
      },
    ])
    setQ("")
  }
  const setQuantity = (variantId: string, value: number) => {
    onChange(
      additions.map((addition) =>
        addition.variantId === variantId ? { ...addition, quantity: value } : addition,
      ),
    )
  }
  const remove = (variantId: string) => {
    onChange(additions.filter((addition) => addition.variantId !== variantId))
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Text size="small" weight="plus">
        {m.add_a_line()}
      </Text>
      <Input
        type="search"
        size="small"
        value={q}
        placeholder={m.search_variant_by_sku_or_product()}
        aria-label={m.search_variants()}
        disabled={disabled}
        onChange={(event) => setQ(event.currentTarget.value)}
      />
      {q.trim().length > 0 && results.length > 0 ? (
        <div className="flex flex-col gap-1">
          {results.map((row) => (
            <Button
              key={row.publicId}
              type="button"
              size="small"
              variant="secondary"
              className="justify-start"
              disabled={disabled}
              onClick={() => select(row)}
            >
              {`${row.productName}${row.variantName ? ` · ${row.variantName}` : ""} · ${row.sku}`}
            </Button>
          ))}
        </div>
      ) : null}
      {q.trim().length > 0 && query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : null}
      {q.trim().length > 0 && !query.error && !query.isPending && results.length === 0 ? (
        <Hint>{m.no_matching_variants()}</Hint>
      ) : null}
      {additions.map((addition) => (
        <div key={addition.variantId} className="flex flex-wrap items-center justify-between gap-2">
          <Text size="small">
            {addition.name} · {addition.sku ?? "-"}
          </Text>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              max={1_000_000}
              className="w-24"
              aria-label={m.add_quantity_for({ name: addition.name })}
              disabled={disabled}
              value={addition.quantity}
              onChange={(event) => setQuantity(addition.variantId, Number(event.target.value))}
            />
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={disabled}
              onClick={() => remove(addition.variantId)}
            >
              {m.cancel()}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
