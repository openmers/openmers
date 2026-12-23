import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { VariantSearchPicker } from "../prices/VariantSearchPicker"
import type { ProductDetail } from "./productFormState"

type Variant = ProductDetail["variants"][number]
type Item = Variant["components"][number]

/** Sells a variant as a set of other products: its price stays its own, stock comes from the contents. */
export function SetContentsDialog({ variant }: { variant: Variant }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.products.variants.setComponents({
        variantId: variant.publicId,
        components: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
      }),
    onSuccess: () => {
      toast.success("Set contents saved")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() })
    },
  })
  const update = (variantId: string, quantity: number) =>
    setItems((list) =>
      list.map((item) => (item.variantId === variantId ? { ...item, quantity } : item)),
    )

  return (
    <>
      <Button
        size="small"
        variant="secondary"
        onClick={() => {
          setItems(variant.components ?? [])
          save.reset()
          setOpen(true)
        }}
      >
        Set contents
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Set contents: {variant.sku}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-4">
            <FocusModalDescription>
              Pick the products sold together under this variant's own price. Stock is taken from
              each of them, and the set sells as many as the scarcest one allows. Leave the list
              empty to sell it as an ordinary product.
            </FocusModalDescription>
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
                  className="w-20"
                  aria-label={`Quantity of ${item.sku}`}
                  min={1}
                  max={999}
                  step={1}
                  value={item.quantity || ""}
                  onChange={(event) => update(item.variantId, Number(event.currentTarget.value))}
                />
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  aria-label={`Remove ${item.sku}`}
                  onClick={() =>
                    setItems((list) => list.filter((row) => row.variantId !== item.variantId))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
            <VariantSearchPicker
              selected={[]}
              onSelect={(pick) =>
                setItems((list) =>
                  list.some((row) => row.variantId === pick.publicId)
                    ? list
                    : [
                        ...list,
                        {
                          variantId: pick.publicId,
                          sku: pick.sku,
                          name: pick.name,
                          quantity: 1,
                        },
                      ],
                )
              }
            />
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={save.isPending}
              disabled={items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1)}
              onClick={() => save.mutate()}
            >
              Save
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
