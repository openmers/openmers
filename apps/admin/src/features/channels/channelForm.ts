import { type ContractClient, channelUpdateInputSchema, type contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>
export type ChannelDetail = Awaited<ReturnType<Client["admin"]["channels"]["get"]>>
export type UpdateInput = Parameters<Client["admin"]["channels"]["update"]>[0]

/** Form state: lists are edited as comma-separated text. */
export type ChannelFormValues = {
  statementName: string
  syncPrices: boolean
  defaultCurrency: string
  currencies: string
  timezone: string
}
export type ChannelField = keyof ChannelFormValues
export type FieldErrors = Partial<Record<ChannelField | "form", string>>

export function toValues(channel: ChannelDetail): ChannelFormValues {
  return {
    statementName: channel.statementName ?? "",
    syncPrices: channel.syncPrices,
    defaultCurrency: channel.defaultCurrency,
    currencies: channel.currencies.join(", "),
    timezone: channel.timezone,
  }
}

const list = (text: string) =>
  text
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean)

export function toUpdateInput(channel: ChannelDetail, values: ChannelFormValues): UpdateInput {
  return {
    id: channel.id,
    version: channel.version,
    statementName: values.statementName.trim() || null,
    syncPrices: values.syncPrices,
    defaultCurrency: values.defaultCurrency.trim().toUpperCase(),
    currencies: list(values.currencies),
    defaultLang: channel.defaultLang,
    langs: channel.langs,
    timezone: values.timezone.trim(),
  }
}

/** Contract rules plus the cross-field rule the API enforces: the default currency must be in the list. */
export function validate(input: UpdateInput): FieldErrors {
  const errors: FieldErrors = {}
  const parsed = channelUpdateInputSchema.safeParse(input)
  for (const issue of parsed.success ? [] : parsed.error.issues) {
    const field = issue.path[0]
    if (typeof field === "string" && field in input) {
      errors[field as ChannelField] ??= m.this_value_is_invalid()
    }
  }
  if (!errors.defaultCurrency && !input.currencies.includes(input.defaultCurrency)) {
    errors.defaultCurrency = m.must_be_one_of_the_currencies()
  }
  return errors
}
