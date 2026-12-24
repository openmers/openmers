import { Button, Hint, Input, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

export type VariantSearchPick = {
  publicId: string
  name: string
  sku: string
}

const SEARCH_LIMIT = 8

/** Variant search picker: find by product name or SKU and keep the picked name and SKU visible. */
export function VariantSearchPicker({
  selected,
  onSelect,
}: {
  selected: readonly VariantSearchPick[]
  onSelect: (pick: VariantSearchPick) => void
}) {
  const [q, setQ] = useState("")
  const query = useQuery({
    ...rpc.admin.orders.searchVariants.queryOptions({
      input: { limit: SEARCH_LIMIT, q: q.trim() },
    }),
    enabled: q.trim().length > 0,
  })
  const chosen = new Set(selected.map((pick) => pick.publicId))
  const results = (query.data?.items ?? []).filter((row) => !chosen.has(row.publicId))

  function select(row: {
    publicId: string
    sku: string
    productName: string
    variantName: string
  }) {
    if (chosen.has(row.publicId)) return
    onSelect({
      publicId: row.publicId,
      name: row.variantName ? `${row.productName} · ${row.variantName}` : row.productName,
      sku: row.sku,
    })
    setQ("")
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Text size="small" weight="plus">
        {m.add_a_variant()}
      </Text>
      <Input
        type="search"
        size="small"
        value={q}
        placeholder={m.search_variant_by_name_or_sku()}
        aria-label={m.search_variants()}
        onChange={(event) => setQ(event.currentTarget.value)}
      />
      {query.error ? (
        <Text role="alert" className="text-destructive">
          {toApiError(query.error).message}
        </Text>
      ) : null}
      {q.trim().length > 0 && results.length > 0 ? (
        <div className="flex flex-col gap-1">
          {results.map((row) => (
            <Button
              key={row.publicId}
              type="button"
              size="small"
              variant="secondary"
              className="justify-start"
              onClick={() => select(row)}
            >
              {`${row.productName}${row.variantName ? ` · ${row.variantName}` : ""} · ${row.sku}`}
            </Button>
          ))}
        </div>
      ) : null}
      {q.trim().length > 0 && !query.isPending && results.length === 0 ? (
        <Hint>{m.no_matching_variants()}</Hint>
      ) : null}
      {selected.map((pick) => (
        <Text key={pick.publicId} size="small">
          {pick.name} · {pick.sku}
        </Text>
      ))}
    </div>
  )
}
