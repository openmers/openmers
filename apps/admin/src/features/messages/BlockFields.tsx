import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { Hint, Input, Label } from "@openmers/ui"
import { useId } from "react"
import { RichTextEditor } from "../../components/RichTextEditor"
import { m } from "../../paraglide/messages.js"
import { DiscountCodeField } from "./DiscountCodeField"
import { ImageField } from "./ImageField"
import { ProductsFields } from "./ProductsFields"

const NAMES = [
  { name: "first_name", label: m.first_name() },
  { name: "shop", label: m.store_name() },
]

export function TextField(props: {
  label: string
  value: string
  maxLength: number
  hint?: string
  placeholder?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{props.label}</Label>
      <Input
        id={id}
        value={props.value}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
      {props.hint ? <Hint>{props.hint}</Hint> : null}
    </div>
  )
}

/** The fields of one part of a message. */
export function BlockFields({
  block,
  onChange,
}: {
  block: MessageBlock
  onChange: (block: MessageBlock) => void
}) {
  switch (block.type) {
    case "text":
      return (
        <RichTextEditor
          value={block.html}
          placeholder={m.write_your_e_mail()}
          variables={NAMES}
          onChange={(html) => onChange({ ...block, html })}
        />
      )
    case "button":
      return (
        <>
          <TextField
            label={m.block_button_label()}
            value={block.label}
            maxLength={80}
            onChange={(label) => onChange({ ...block, label })}
          />
          <TextField
            label={m.block_link()}
            value={block.url}
            maxLength={2000}
            hint={m.block_link_hint()}
            onChange={(url) => onChange({ ...block, url })}
          />
        </>
      )
    case "image":
      return <ImageField block={block} onChange={onChange} />
    case "products":
      return <ProductsFields block={block} onChange={onChange} />
    case "discount":
      return (
        <>
          <DiscountCodeField value={block.code} onChange={(code) => onChange({ ...block, code })} />
          <TextField
            label={m.block_title()}
            value={block.title}
            maxLength={120}
            onChange={(title) => onChange({ ...block, title })}
          />
          <TextField
            label={m.block_note()}
            value={block.text}
            maxLength={300}
            onChange={(text) => onChange({ ...block, text })}
          />
        </>
      )
    case "cart":
      return <Hint>{m.block_cart_hint()}</Hint>
    case "divider":
      return null
  }
}
