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
  toast,
} from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { usePriceStockColumns } from "./priceStock"
import { VariantBulkFields } from "./VariantBulkFields"
import { type BulkValues, bulkPatch, bulkPrice, emptyBulk } from "./variantBulk"
import { type TaxCategory, type VariantDetail, variantErrorMessage } from "./variantFormState"

/** Writes the same values to every selected variant. */
export function VariantBulkDialog({
  productId,
  variants,
  taxCategories,
  onDone,
}: {
  productId: string
  variants: VariantDetail[]
  taxCategories: TaxCategory[]
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const { lists, canPrice } = usePriceStockColumns()
  const list = canPrice ? lists[0] : undefined
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<BulkValues>(emptyBulk)

  const save = useMutation({
    mutationFn: async () => {
      if (list) await savePrices(list, values, variants)
      const items = variants.flatMap((variant) => {
        const patch = bulkPatch(values, variant)
        const { publicId, version } = variant
        return Object.keys(patch).length > 0
          ? [{ publicId, productPublicId: productId, version, patch }]
          : []
      })
      for (let at = 0; at < items.length; at += 100) {
        const results = await rpc.admin.products.variants.updateMany({
          items: items.slice(at, at + 100),
        })
        const failed = results.filter((result) => !result.ok)
        const first = failed[0]
        if (first && !first.ok) {
          throw new Error(
            m.variants_were_not_changed({
              count: failed.length,
              message: serverLabel(("message" in first && first.message) || first.code),
            }),
          )
        }
      }
    },
    onSuccess: () => {
      toast.success(m.variants_saved({ count: variants.length }))
      setOpen(false)
      onDone()
    },
    // Also after a failure: some variants may be written by then.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.products.key() }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
      ]),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <>
      <Button
        size="small"
        variant="secondary"
        onClick={() => {
          setValues(emptyBulk)
          save.reset()
          setOpen(true)
        }}
      >
        <Pencil aria-hidden />
        {m.edit_selected({ count: variants.length })}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>{m.edit_variants({ count: variants.length })}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <FocusModalDescription>{m.empty_fields_stay_as_they_are()}</FocusModalDescription>
              {save.error ? (
                <Alert variant="error">
                  {save.error.constructor === Error
                    ? save.error.message
                    : variantErrorMessage(save.error)}
                </Alert>
              ) : null}
              <VariantBulkFields
                values={values}
                currency={list?.currency}
                taxCategories={taxCategories}
                change={(patch) => setValues({ ...values, ...patch })}
              />
            </FocusModalBody>
            <FocusModalFooter>
              <FocusModalClose asChild>
                <Button type="button" variant="secondary" disabled={save.isPending}>
                  {m.cancel()}
                </Button>
              </FocusModalClose>
              <Button type="submit" isLoading={save.isPending}>
                {m.save()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}

/** The new price keeps the stored price before discount, and the other way round. */
async function savePrices(
  list: { publicId: string; currency: string },
  values: BulkValues,
  variants: VariantDetail[],
) {
  const { amount, before } = bulkPrice(values, list.currency)
  if (amount === null || before === null) throw new Error(m.enter_a_valid_price())
  if (amount === undefined && before === undefined) return
  for (let at = 0; at < variants.length; at += 100) {
    const ids = variants.slice(at, at + 100).map((variant) => variant.publicId)
    const stored = await rpc.admin.prices.get({
      variantPublicIds: ids,
      priceListPublicIds: [list.publicId],
    })
    const items = ids.flatMap((variantPublicId) => {
      const row = stored.find((item) => item.variant === variantPublicId && item.minQty === 1)
      const price = amount ?? row?.amount
      if (price === undefined) return []
      return [{ variantPublicId, amount: price, compareAtAmount: before ?? row?.compareAtAmount }]
    })
    if (items.length === 0) continue
    const results = await rpc.admin.prices.set({ priceListPublicId: list.publicId, items })
    const failed = results.find((result) => !result.ok)
    if (failed && !failed.ok) throw new Error(serverLabel(failed.message ?? failed.code))
  }
}
