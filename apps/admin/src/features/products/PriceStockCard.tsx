import {
  Alert,
  Button,
  Container,
  CurrencyInput,
  Heading,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { currencySymbol, toMajorUnits, toMinorUnits } from "../prices/money"
import { parseCount, usePriceStockColumns } from "./priceStock"
import { type ProductDetail, variantLabel } from "./productFormState"

/** Variants shown at a time: each one reads its own stock. */
const STEP = 20
// shortcut: one price request, further variants are priced on the price list page.
const MAX_SHOWN = 100

/** Base price and on-hand stock of every variant, edited in place and saved together. */
export function PriceStockCard({ variants, options }: Pick<ProductDetail, "variants" | "options">) {
  const queryClient = useQueryClient()
  const { lists, locations, canPrice, canStock, isLoading, error } = usePriceStockColumns()
  const [limit, setLimit] = useState(STEP)
  // Only typed cells live here, keyed by variant and column, so a refetch never discards them.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const shown = variants.slice(0, limit)
  const ids = shown.map((variant) => variant.publicId)
  const listIds = lists.map((list) => list.publicId)
  const prices = useQuery({
    ...rpc.admin.prices.get.queryOptions({
      input: { variantPublicIds: ids, priceListPublicIds: listIds },
    }),
    enabled: listIds.length > 0 && ids.length > 0,
  })
  const levels = useQueries({
    queries: shown.map((variant) => ({
      ...rpc.admin.stock.levels.get.queryOptions({ input: { variantPublicId: variant.publicId } }),
      enabled: locations.length > 0 && variant.trackInventory,
    })),
  })

  const priceOf = (variant: string, list: (typeof lists)[number]) => {
    const row = prices.data?.find(
      (item) => item.variant === variant && item.priceList === list.publicId && item.minQty === 1,
    )
    return row ? toMajorUnits(row.amount, list.currency) : ""
  }
  const onHand = (index: number, location: string) =>
    levels[index]?.data?.find((level) => level.location === location)?.onHand ?? 0
  const cell = (variant: string, column: string) => `${variant}:${column}`
  const type = (key: string, value: string) => setTyped((now) => ({ ...now, [key]: value }))

  const save = useMutation({
    mutationFn: async () => {
      for (const list of lists) {
        const items = ids.flatMap((variantPublicId) => {
          const value = typed[cell(variantPublicId, list.publicId)]
          if (value === undefined || value === priceOf(variantPublicId, list)) return []
          const amount = toMinorUnits(value, list.currency)
          if (amount === null) throw new Error("Enter a valid price in every changed row.")
          // keeps the "compare at" price, which is edited on the price list page
          const compareAtAmount = prices.data?.find(
            (item) =>
              item.variant === variantPublicId &&
              item.priceList === list.publicId &&
              item.minQty === 1,
          )?.compareAtAmount
          return [{ variantPublicId, amount, compareAtAmount }]
        })
        if (items.length === 0) continue
        const results = await rpc.admin.prices.set({ priceListPublicId: list.publicId, items })
        const failed = results.find((result) => !result.ok)
        if (failed && !failed.ok) throw new Error(failed.message ?? failed.code)
      }
      for (const [index, variantPublicId] of ids.entries()) {
        for (const { publicId: locationPublicId } of locations) {
          const value = typed[cell(variantPublicId, locationPublicId)]
          if (value === undefined) continue
          const count = parseCount(value)
          if (count === null) throw new Error("Stock must be a whole number, zero or more.")
          // sent as a difference, so a sale made meanwhile is not overwritten
          const delta = count - onHand(index, locationPublicId)
          if (delta === 0) continue
          await rpc.admin.stock.levels.adjust({ variantPublicId, locationPublicId, delta })
        }
      }
    },
    onSuccess: () => {
      setProblem(null)
      toast.success("Prices and stock saved")
    },
    onError: (failure) =>
      setProblem(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
    onSettled: async (_data, failure) => {
      // Also after a failure: what was written before it must not be sent a second time.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.stock.key() }),
      ])
      if (!failure) setTyped({})
    },
  })

  // Holds the card's place, so what is below it does not jump.
  if (isLoading) return <Skeleton className="h-56 w-full" />
  if (lists.length === 0 && locations.length === 0 && !error) return null
  const loaded = !levels.some((level) => level.isLoading) && !prices.isLoading
  const dirty = Object.keys(typed).length > 0
  return (
    <Container className="flex flex-col gap-3 px-0">
      <Heading level="h3" className="px-6">
        Price and stock
      </Heading>
      {error || problem ? (
        <Alert variant="error" className="mx-6">
          {error ? toApiError(error).message : problem}
        </Alert>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>Variant</TableHeaderCell>
            {lists.map((list) => (
              <TableHeaderCell key={list.publicId}>Price ({list.currency})</TableHeaderCell>
            ))}
            {locations.map((location) => (
              <TableHeaderCell key={location.publicId}>
                In stock{locations.length > 1 ? ` (${location.name})` : ""}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((variant, index) => (
            <TableRow key={variant.publicId}>
              <TableCell>
                {variantLabel(variant, options) || variant.sku}
                {variant.optionValues.length > 0 ? (
                  <Text size="xsmall" className="text-muted-foreground">
                    {variant.sku}
                  </Text>
                ) : null}
              </TableCell>
              {lists.map((list) => {
                const key = cell(variant.publicId, list.publicId)
                return (
                  <TableCell key={list.publicId}>
                    <CurrencyInput
                      size="small"
                      symbol={currencySymbol(list.currency)}
                      code={list.currency}
                      aria-label={`Price of ${variant.sku} in ${list.currency}`}
                      disabled={!canPrice || !loaded}
                      value={typed[key] ?? priceOf(variant.publicId, list)}
                      onChange={(event) => type(key, event.target.value)}
                    />
                  </TableCell>
                )
              })}
              {locations.map((location) => {
                const key = cell(variant.publicId, location.publicId)
                return (
                  <TableCell key={location.publicId}>
                    {variant.trackInventory ? (
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Stock of ${variant.sku} at ${location.name}`}
                        disabled={!canStock || !loaded}
                        value={typed[key] ?? String(onHand(index, location.publicId))}
                        onChange={(event) => type(key, event.target.value)}
                      />
                    ) : (
                      <Text size="small" className="text-muted-foreground">
                        Not tracked
                      </Text>
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex justify-end gap-2 px-6">
        {variants.length > limit && limit < MAX_SHOWN ? (
          <Button type="button" variant="secondary" onClick={() => setLimit(limit + STEP)}>
            Show more variants
          </Button>
        ) : null}
        {canPrice || canStock ? (
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!dirty || !loaded}
            onClick={() => save.mutate()}
          >
            Save prices and stock
          </Button>
        ) : null}
      </div>
    </Container>
  )
}
