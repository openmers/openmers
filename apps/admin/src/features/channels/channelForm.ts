import { type ContractClient, channelUpdateInputSchema, type contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>
export type ChannelDetail = Awaited<ReturnType<Client["admin"]["channels"]["get"]>>
export type UpdateInput = Parameters<Client["admin"]["channels"]["update"]>[0]

export type ChannelFormValues = {
  statementName: string
  type: ChannelDetail["type"]
  syncPrices: boolean
  currencies: string[]
  timezone: string
}
export type ChannelField = keyof ChannelFormValues
export type FieldErrors = Partial<Record<ChannelField | "form", string>>

export function toValues(channel: ChannelDetail): ChannelFormValues {
  return {
    statementName: channel.statementName ?? "",
    type: channel.type,
    syncPrices: channel.syncPrices,
    currencies: channel.currencies,
    timezone: channel.timezone,
  }
}

export function toUpdateInput(channel: ChannelDetail, values: ChannelFormValues): UpdateInput {
  return {
    id: channel.id,
    version: channel.version,
    statementName: values.statementName.trim() || null,
    type: values.type,
    syncPrices: values.syncPrices,
    defaultCurrency: channel.defaultCurrency,
    currencies: values.currencies,
    defaultLang: channel.defaultLang,
    langs: channel.langs,
    timezone: values.timezone.trim(),
  }
}

/** The contract's own rules, told at the field they are about. */
export function validate(input: UpdateInput): FieldErrors {
  const errors: FieldErrors = {}
  const parsed = channelUpdateInputSchema.safeParse(input)
  for (const issue of parsed.success ? [] : parsed.error.issues) {
    const field = issue.path[0]
    if (typeof field === "string" && field in input) {
      errors[field as ChannelField] ??= m.this_value_is_invalid()
    }
  }
  return errors
}
