import {
  Button,
  CurrencyInput,
  Heading,
  Table,
  TableCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { currencySymbol, toMajorUnits } from "./money"
import { buildPriceItems, type PriceEntryItem, type PriceEntryValues } from "./priceEntry"
import type { PriceRow } from "./priceForm"

function existingRow(rows: PriceRow[], variantId: string): PriceRow | undefined {
  return rows.find((row) => row.variant === variantId && row.minQty === 1)
}

function initialEntry(variantId: string, rows: PriceRow[], currency: string): PriceEntryValues {
  const row = existingRow(rows, variantId)
  return {
    variantPublicId: variantId,
    amount: row ? toMajorUnits(row.amount, currency) : "",
    compareAt: row?.compareAtAmount == null ? "" : toMajorUnits(row.compareAtAmount, currency),
  }
}

/** Editable prices for the entered variants; `prices.set` returns one result per row. */
export function PriceEntriesTable({
  priceListId,
  currency,
  variantIds,
  rows,
  canWrite,
}: {
  priceListId: string
  currency: string
  variantIds: string[]
  rows: PriceRow[]
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  // Only typed entries live in state, so new variants and refetched rows never discard them.
  const [edited, setEdited] = useState<Record<string, PriceEntryValues>>({})
  const entryFor = (id: string) => edited[id] ?? initialEntry(id, rows, currency)
  const [results, setResults] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const symbol = currencySymbol(currency)
  const byVariant = useMemo(
    () => Object.fromEntries(variantIds.map((id) => [id, existingRow(rows, id)])),
    [rows, variantIds],
  )

  const save = useMutation({
    mutationFn: (items: PriceEntryItem[]) =>
      rpc.admin.prices.set({ priceListPublicId: priceListId, items }),
    onSuccess: (result, items) => {
      const next: Record<string, string> = {}
      for (const entry of result) {
        const variantId = items[entry.index]?.variantPublicId
        if (!variantId) continue
        next[variantId] = entry.ok ? m.saved_2() : serverLabel(entry.message ?? entry.code)
      }
      setResults(next)
      if (result.some((entry) => !entry.ok)) toast.error(m.some_prices_were_not_saved())
      else toast.success(m.prices_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.prices.get.key({
          input: { variantPublicIds: variantIds, priceListPublicIds: [priceListId] },
        }),
      })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function update(variantId: string, field: "amount" | "compareAt", value: string) {
    setEdited((current) => {
      const entry = current[variantId] ?? initialEntry(variantId, rows, currency)
      return { ...current, [variantId]: { ...entry, [field]: value } }
    })
  }

  function submit() {
    const entries = variantIds.map(entryFor)
    const built = buildPriceItems(entries, currency)
    setResults({})
    if (built.invalid.length > 0) {
      setError(m.enter_a_valid_amount_for({ invalid: built.invalid.join(", ") }))
      return
    }
    setError(null)
    save.mutate(built.items)
  }

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h3">{m.prices()}</Heading>
      {error ? (
        <Text role="alert" className="text-destructive">
          {error}
        </Text>
      ) : null}
      <Table>
        <TableRow>
          <TableCell>{m.variant()}</TableCell>
          <TableCell>{m.amount()}</TableCell>
          <TableCell>{m.compare_at()}</TableCell>
          {canWrite ? <TableCell>{m.result()}</TableCell> : null}
        </TableRow>
        {variantIds.map((variantId) => {
          const entry = entryFor(variantId)
          const row = byVariant[variantId]
          return (
            <TableRow key={variantId}>
              <TableCell>{variantId}</TableCell>
              <TableCell>
                {canWrite ? (
                  <CurrencyInput
                    size="small"
                    symbol={symbol}
                    code={currency}
                    aria-label={m.amount_3({ variantId })}
                    value={entry.amount}
                    onChange={(event) => update(variantId, "amount", event.target.value)}
                  />
                ) : (
                  <Text size="small">{row ? formatMoney(row.amount, currency) : "-"}</Text>
                )}
              </TableCell>
              <TableCell>
                {canWrite ? (
                  <CurrencyInput
                    size="small"
                    symbol={symbol}
                    code={currency}
                    aria-label={m.compare_at_2({ variantId })}
                    value={entry.compareAt}
                    onChange={(event) => update(variantId, "compareAt", event.target.value)}
                  />
                ) : (
                  <Text size="small">
                    {row?.compareAtAmount == null
                      ? "-"
                      : formatMoney(row.compareAtAmount, currency)}
                  </Text>
                )}
              </TableCell>
              {canWrite ? (
                <TableCell>
                  <Text size="small">{results[variantId] ?? ""}</Text>
                </TableCell>
              ) : null}
            </TableRow>
          )
        })}
      </Table>
      {canWrite ? (
        <div className="flex justify-end">
          <Button type="button" isLoading={save.isPending} onClick={submit}>
            {m.save_prices()}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
