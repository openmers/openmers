import { Alert, Button, Input, Text, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { RecordSearch } from "../../../components/RecordSearch"
import { RemoveButton } from "../../../components/RemoveButton"
import { rpc } from "../../../lib/api"
import { toApiError } from "../../../lib/apiError"
import { searchVariants } from "../../../lib/recordLookup"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import { Tool } from "./Section"

type Variant = ProductDetail["variants"][number]
type Item = Variant["components"][number]

/** Sells a variant as a set of other products: its price stays its own, stock comes from the contents. */
export function SetContents({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [items, setItems] = useState<Item[]>(variant.components ?? [])
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.products.variants.setComponents({
        variantId: variant.publicId,
        components: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
      }),
    onSuccess: () => {
      toast.success(m.set_contents_saved())
      onClose()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
  })
  const update = (variantId: string, quantity: number) =>
    setItems((list) =>
      list.map((item) => (item.variantId === variantId ? { ...item, quantity } : item)),
    )

  return (
    <Tool title={m.set_contents()} hint={m.pick_the_products_sold_together_under_this_variants()}>
      {save.error ? (
        <Alert variant="error" role="alert">
          {toApiError(save.error).message}
        </Alert>
      ) : null}
      {items.map((item) => (
        <div key={item.variantId} className="flex items-center gap-3">
          <div className="flex flex-1 flex-col">
            <Text weight="plus">{item.name}</Text>
            <Text size="small" className="text-muted-foreground">
              {item.sku}
            </Text>
          </div>
          <Input
            type="number"
            className="w-28"
            aria-label={m.quantity_of_2({ sku: item.sku })}
            min={1}
            max={999}
            step={1}
            value={item.quantity || ""}
            onChange={(event) => update(item.variantId, Number(event.currentTarget.value))}
          />
          <RemoveButton
            name={item.sku}
            onClick={() =>
              setItems((list) => list.filter((row) => row.variantId !== item.variantId))
            }
          />
        </div>
      ))}
      <RecordSearch
        kind="variant"
        search={searchVariants}
        chosen={items.map((item) => item.variantId)}
        size="small"
        placeholder={m.search_variant_by_name_or_sku()}
        aria-label={m.search_variants()}
        empty={m.no_matching_variants()}
        onPick={({ id, title, sku }) =>
          setItems((list) =>
            list.some((row) => row.variantId === id)
              ? list
              : [
                  ...list,
                  {
                    variantId: id,
                    sku,
                    name: title,
                    quantity: 1,
                  },
                ],
          )
        }
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={save.isPending}
          onClick={onClose}
        >
          {m.cancel()}
        </Button>

        <Button
          type="button"
          size="small"
          isLoading={save.isPending}
          disabled={items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1)}
          onClick={() => save.mutate()}
        >
          {m.save()}
        </Button>
      </div>
    </Tool>
  )
}
