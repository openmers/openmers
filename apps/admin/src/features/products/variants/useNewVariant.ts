import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import { codeOf } from "../productOptionsForm"
import type { useVariantCells } from "../useVariantCells"
import { buildVariantCreate, type VariantDetail, variantErrorMessage } from "../variantFormState"
import { NEW_VARIANT, type VariantDrafts } from "./useVariantDrafts"

type Value = ProductDetail["options"][number]["values"][number]

/** Starts like the product's first variant, as the ones made from an option do. */
const blankOf = (first: VariantDetail): VariantDetail => ({
  ...first,
  publicId: NEW_VARIANT,
  sku: "",
  barcode: null,
  cost: null,
  costCurrency: null,
  version: 0,
  optionValues: [],
  facetValues: [],
  customFields: null,
  components: [],
})

/** A variant being added beside the list. It is written with the page, or by its own button. */
export function useNewVariant({
  product,
  drafts,
  cells,
  onAdded,
}: {
  product: ProductDetail
  drafts: VariantDrafts
  cells: ReturnType<typeof useVariantCells>
  onAdded: (variantId: string) => void
}) {
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  // values the options do not have yet; they are stored together with the variant
  const [fresh, setFresh] = useState<Record<string, Value[]>>({})
  const first = product.variants[0]
  const blank = first ? blankOf(first) : undefined
  const draft = blank ? drafts.draft(blank) : undefined
  const chosen = draft?.values.optionValues ?? {}
  const options = product.options.map((option) => ({
    ...option,
    values: [
      ...option.values,
      ...(fresh[option.code] ?? []).filter(
        ({ code }) => !option.values.some((value) => value.code === code),
      ),
    ],
  }))
  const ready = options.every((option) => chosen[option.code])

  function pick(option: string, code: string) {
    if (!blank || !draft) return
    drafts.change(blank, {
      values: { ...draft.values, optionValues: { ...chosen, [option]: code } },
    })
  }

  function stop() {
    setAdding(false)
    setFresh({})
    drafts.drop(NEW_VARIANT)
    cells.drop(NEW_VARIANT)
  }

  /** Writes the values its options lack; the version is read now, the page may just have raised it. */
  async function storeValues() {
    const added = options.filter((option) =>
      (fresh[option.code] ?? []).some(({ code }) => code === chosen[option.code]),
    )
    if (added.length === 0) return
    const now = await rpc.admin.products.get({ publicId: product.publicId })
    await rpc.admin.products.setOptions({
      publicId: product.publicId,
      version: now.version,
      createMissing: false,
      options: now.options.map((option) => {
        const value = fresh[option.code]?.find(({ code }) => code === chosen[option.code])
        const values = option.values.map(({ code, name }) => ({ code, name }))
        return {
          code: option.code,
          name: option.name,
          values:
            value && !values.some(({ code }) => code === value.code)
              ? [...values, { code: value.code, name: value.name }]
              : values,
        }
      }),
    })
  }

  async function save(): Promise<boolean> {
    if (!adding || !blank || !draft) return true
    // opened but not begun: nothing to write
    if (options.length > 0 && Object.values(chosen).every((code) => !code)) return true
    if (!ready) {
      drafts.refuse(blank, { form: m.choose_every_option() })
      return false
    }
    const built = buildVariantCreate(draft.values, draft.facetValues, options, draft.customFields)
    if (Object.keys(built.errors).length > 0) {
      drafts.refuse(blank, built.errors)
      return false
    }
    try {
      await storeValues()
      const { publicId } = await rpc.admin.products.variants.create({
        productPublicId: product.publicId,
        variant: built.variant,
      })
      const priced = await cells.saveNew(publicId)
      await queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: product.publicId } }),
      })
      setAdding(false)
      setFresh({})
      drafts.drop(NEW_VARIANT)
      onAdded(publicId)
      return priced
    } catch (error) {
      drafts.refuse(blank, { form: variantErrorMessage(error) })
      return false
    }
  }

  return {
    adding,
    blank,
    options,
    chosen,
    ready,
    save,
    stop,
    start: () => {
      if (!adding && first) {
        for (const list of cells.lists) {
          const price = list.follow ? "" : cells.price(first.publicId, list)
          if (price) cells.type([NEW_VARIANT], list.publicId, price)
        }
      }
      setAdding(true)
    },
    pick,
    addValue: (option: string, name: string) => {
      const value = { code: codeOf(name), name, position: 0 }
      const known = options.find((item) => item.code === option)?.values
      if (!known?.some(({ code }) => code === value.code)) {
        setFresh((now) => ({ ...now, [option]: [...(now[option] ?? []), value] }))
      }
      pick(option, value.code)
    },
    /** With this value it would be a variant the product already has. */
    isTaken: (option: string, code: string) => {
      const wanted = { ...chosen, [option]: code }
      return (
        product.options.every((item) => wanted[item.code]) &&
        product.variants.some((variant) =>
          variant.optionValues.every((entry) => wanted[entry.option] === entry.value),
        )
      )
    },
  }
}

export type NewVariant = ReturnType<typeof useNewVariant>
