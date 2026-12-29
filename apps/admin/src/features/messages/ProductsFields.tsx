import type { MessageBlock, ProductPick } from "@openmers/contract/messageBlocks"
import { Hint, Label, NumberInput } from "@openmers/ui"
import { useId } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { RecordListField } from "../../components/RecordListField"
import { m } from "../../paraglide/messages.js"

type ProductsBlock = Extract<MessageBlock, { type: "products" }>

const START: Record<ProductPick["from"], ProductPick> = {
  bestsellers: { from: "bestsellers" },
  newest: { from: "newest" },
  collection: { from: "collection", collection: "" },
  picked: { from: "picked", products: [] },
}

const OPTIONS = [
  { value: "bestsellers", label: m.block_bestsellers() },
  { value: "newest", label: m.block_newest() },
  { value: "collection", label: m.block_from_collection() },
  { value: "picked", label: m.block_picked() },
]

/** Which products a message shows; all but the picked ones are chosen when it is sent. */
export function ProductsFields({
  block,
  onChange,
}: {
  block: ProductsBlock
  onChange: (block: ProductsBlock) => void
}) {
  const id = useId()
  const { pick, count } = block
  return (
    <>
      <ChoiceField
        id={`${id}-from`}
        label={m.block_which_products()}
        value={pick.from}
        options={OPTIONS}
        disabled={false}
        onChange={(from) => onChange({ ...block, pick: START[from as ProductPick["from"]] })}
      />
      {pick.from === "collection" ? (
        <RecordListField
          id={`${id}-collection`}
          label={m.collection()}
          type="collection"
          single
          disabled={false}
          value={pick.collection}
          onChange={(collection) => onChange({ ...block, pick: { ...pick, collection } })}
        />
      ) : null}
      {pick.from === "picked" ? (
        <RecordListField
          id={`${id}-products`}
          label={m.products()}
          type="product"
          disabled={pick.products.length >= 12}
          value={pick.products.join(", ")}
          onChange={(value) => {
            const products = value.split(",").flatMap((part) => part.trim() || [])
            onChange({ ...block, pick: { ...pick, products }, count: Math.max(products.length, 1) })
          }}
        />
      ) : (
        <div className="flex max-w-40 flex-col gap-1">
          <Label htmlFor={`${id}-count`}>{m.block_how_many()}</Label>
          <NumberInput
            id={`${id}-count`}
            type="number"
            min={1}
            max={12}
            value={count}
            onChange={(event) => {
              const next = Math.trunc(Number(event.target.value))
              if (next >= 1 && next <= 12) onChange({ ...block, count: next })
            }}
          />
        </div>
      )}
      <Hint>{m.block_products_hint()}</Hint>
    </>
  )
}
