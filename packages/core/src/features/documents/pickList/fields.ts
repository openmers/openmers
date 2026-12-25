/** Columns a pick list can have. */
export const PICK_LIST_FIELDS = [
  "shelf",
  "image",
  "name",
  "sku",
  "quantity",
  "orders",
  "tags",
] as const

export type PickListField = (typeof PICK_LIST_FIELDS)[number]

export const DEFAULT_PICK_LIST: PickListField[] = [
  "shelf",
  "image",
  "name",
  "sku",
  "quantity",
  "orders",
]

const isField = (value: string): value is PickListField =>
  (PICK_LIST_FIELDS as readonly string[]).includes(value)

export const readPickListFields = (stored: string[] | null | undefined): PickListField[] =>
  stored ? stored.filter(isField) : DEFAULT_PICK_LIST
