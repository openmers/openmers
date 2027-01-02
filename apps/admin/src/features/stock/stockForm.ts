import type { ContractClient, contract } from "@openmers/contract"

type Client = ContractClient<typeof contract>

export type StockLocation = Awaited<
  ReturnType<Client["admin"]["stock"]["locations"]["list"]>
>[number]
export type CreateLocationInput = Parameters<Client["admin"]["stock"]["locations"]["create"]>[0]
export type StockLevel = Awaited<ReturnType<Client["admin"]["stock"]["levels"]["get"]>>[number]

export type StockHistoryRow = Awaited<
  ReturnType<Client["admin"]["stock"]["levels"]["history"]>
>["items"][number]
/** The product with its option values, e.g. "Shirt · Red / M". */
export const stockName = (row: Pick<StockListRow, "productName" | "variantName">) =>
  [row.productName, row.variantName].filter(Boolean).join(" · ")

export type StockListRow = Awaited<
  ReturnType<Client["admin"]["stock"]["levels"]["list"]>
>["items"][number]

export type LocationValues = {
  name: string
  addressLine1: string
  addressLine2: string
  city: string
  region: string
  district: string
  postalCode: string
  countryCode: string
  active: boolean
  pickupEnabled: boolean
  channelPriority: string
  fulfillmentEmail: string
}

export const emptyLocation: LocationValues = {
  name: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  region: "",
  district: "",
  postalCode: "",
  countryCode: "",
  active: true,
  pickupEnabled: false,
  channelPriority: "",
  fulfillmentEmail: "",
}

/** The form of a location that exists already. */
export const locationValues = (location: StockLocation): LocationValues => ({
  name: location.name,
  addressLine1: location.addressLine1 ?? "",
  addressLine2: location.addressLine2 ?? "",
  city: location.city ?? "",
  region: location.region ?? "",
  district: location.district ?? "",
  postalCode: location.postalCode ?? "",
  countryCode: location.countryCode ?? "",
  active: location.active,
  pickupEnabled: location.pickupEnabled,
  channelPriority: location.channelPriority?.toString() ?? "",
  fulfillmentEmail: location.fulfillmentEmail ?? "",
})

const text = (value: string) => {
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}

/** Empty optional fields become null; `channelPriority` is only sent when it is a whole number. */
export function toCreateInput(values: LocationValues): CreateLocationInput {
  const priority = values.channelPriority.trim()
  const channelPriority = /^\d+$/.test(priority) ? Number(priority) : undefined
  return {
    name: values.name.trim(),
    addressLine1: text(values.addressLine1),
    addressLine2: text(values.addressLine2),
    city: text(values.city),
    region: text(values.region),
    district: text(values.district),
    postalCode: text(values.postalCode),
    countryCode: values.countryCode.trim() === "" ? null : values.countryCode.trim().toUpperCase(),
    active: values.active,
    pickupEnabled: values.pickupEnabled,
    channelPriority,
    fulfillmentEmail: text(values.fulfillmentEmail),
  }
}
