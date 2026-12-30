import { z } from "zod"

// The parts a marketing message is built from. Products, the discount and the cart are filled in when
// it is sent, for the customer it goes to. WhatsApp shows the same parts as a text
// with one picture and two buttons, and products only by name; Telegram as a text with links, one
// picture and buttons.

const link = z.string().trim().max(2000)

/** Which products a message shows. */
export const productPickSchema = z.discriminatedUnion("from", [
  z.object({ from: z.literal("bestsellers") }),
  z.object({ from: z.literal("newest") }),
  /** Public id of a collection. */
  z.object({ from: z.literal("collection"), collection: z.string().max(64) }),
  /** Public ids of products. */
  z.object({ from: z.literal("picked"), products: z.array(z.string().max(64)).max(12) }),
])

export const messageBlockSchema = z.discriminatedUnion("type", [
  /** Simple HTML; `{{first_name}}` and `{{shop}}` are replaced. */
  z.object({ type: z.literal("text"), html: z.string().max(100_000) }),
  z.object({
    type: z.literal("image"),
    src: link,
    alt: z.string().trim().max(200).default(""),
    /** Where a click leads; empty = nowhere. */
    url: link.default(""),
  }),
  z.object({ type: z.literal("button"), label: z.string().trim().max(80), url: link }),
  z.object({
    type: z.literal("products"),
    pick: productPickSchema,
    count: z.number().int().min(1).max(12).default(4),
  }),
  z.object({
    type: z.literal("discount"),
    title: z.string().trim().max(120),
    text: z.string().trim().max(300).default(""),
    /** Discount code of a promotion. */
    code: z.string().trim().max(64),
  }),
  /** What the customer left in the cart, or the product they looked at. */
  z.object({ type: z.literal("cart") }),
  z.object({ type: z.literal("divider") }),
])

export const messageBlocksSchema = z.array(messageBlockSchema).max(40)

export type ProductPick = z.infer<typeof productPickSchema>
export type MessageBlock = z.infer<typeof messageBlockSchema>

/** The first part that is not finished yet: a message with one cannot go out. */
export function unfinishedBlock(blocks: readonly MessageBlock[]): MessageBlock | undefined {
  return blocks.find((block) => {
    if (block.type === "image") return block.src === ""
    if (block.type === "button") return block.label === "" || block.url === ""
    if (block.type === "discount") return block.code === ""
    if (block.type !== "products") return false
    const { pick } = block
    if (pick.from === "collection") return pick.collection === ""
    return pick.from === "picked" && pick.products.length === 0
  })
}

/** What a marketing message is sent with. */
export const messageChannelSchema = z.enum(["email", "whatsapp", "telegram"])

/** With its country code, such as `+905551112233`. */
export const whatsappNumber = z.string().regex(/^\+\d{8,15}$/)
