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
  defaultLang: string
  langs: string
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
    defaultLang: channel.defaultLang,
    langs: channel.langs.join(", "),
    timezone: channel.timezone,
  }
}

const list = (text: string, upper: boolean) =>
  text
    .split(",")
    .map((item) => (upper ? item.trim().toUpperCase() : item.trim().toLowerCase()))
    .filter(Boolean)

export function toUpdateInput(channel: ChannelDetail, values: ChannelFormValues): UpdateInput {
  return {
    id: channel.id,
    version: channel.version,
    statementName: values.statementName.trim() || null,
    syncPrices: values.syncPrices,
    defaultCurrency: values.defaultCurrency.trim().toUpperCase(),
    currencies: list(values.currencies, true),
    defaultLang: values.defaultLang.trim().toLowerCase(),
    langs: list(values.langs, false),
    timezone: values.timezone.trim(),
  }
}

/** Contract rules plus the cross-field rule the API enforces: defaults must be in their lists. */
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
  if (!errors.defaultLang && !input.langs.includes(input.defaultLang)) {
    errors.defaultLang = m.must_be_one_of_the_languages()
  }
  return errors
}
