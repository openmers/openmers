import type { MessageBlock } from "@openmers/contract/messageBlocks"
import {
  Image,
  Minus,
  MousePointerClick,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Type,
} from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

type Kind = MessageBlock["type"]

/** What each part of a message is called, and what a new one starts with. */
export const BLOCK_KINDS: Record<
  Kind,
  { label: string; icon: typeof Type; start: () => MessageBlock }
> = {
  text: { label: m.block_text(), icon: Type, start: () => ({ type: "text", html: "" }) },
  button: {
    label: m.block_button(),
    icon: MousePointerClick,
    start: () => ({ type: "button", label: "", url: "/" }),
  },
  image: {
    label: m.block_image(),
    icon: Image,
    start: () => ({ type: "image", src: "", alt: "", url: "" }),
  },
  products: {
    label: m.block_products(),
    icon: ShoppingBag,
    start: () => ({ type: "products", pick: { from: "bestsellers" }, count: 4 }),
  },
  discount: {
    label: m.block_discount(),
    icon: Tag,
    start: () => ({ type: "discount", title: "", text: "", code: "" }),
  },
  cart: { label: m.block_cart(), icon: ShoppingCart, start: () => ({ type: "cart" }) },
  divider: { label: m.block_divider(), icon: Minus, start: () => ({ type: "divider" }) },
}

export const BLOCK_ORDER = Object.keys(BLOCK_KINDS) as Kind[]
