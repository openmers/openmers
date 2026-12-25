import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type DocumentTemplate = Awaited<ReturnType<typeof rpc.admin.documents.templates.get>>
export type PickListField = NonNullable<DocumentTemplate["fields"]>[number]

export const BUILT_IN_NAMES = {
  pick_list: m.pick_list(),
  packing_slip: m.packing_slip(),
  order_summary: m.order_summary(),
  delivery_note: m.delivery_note(),
}

export const templateName = ({ kind, name }: Pick<DocumentTemplate, "kind" | "name">) =>
  kind === "custom" ? (name ?? "") : BUILT_IN_NAMES[kind]

/** Every column a pick list can have, in the order they are offered. */
export const PICK_LIST_FIELDS: Record<PickListField, string> = {
  shelf: m.shelf(),
  image: m.image(),
  name: m.product(),
  sku: m.sku(),
  quantity: m.quantity(),
  orders: m.orders(),
  tags: m.order_tags(),
}

/** Without these a pick list says nothing. */
export const NEEDED_FIELDS: readonly PickListField[] = ["name", "quantity"]
