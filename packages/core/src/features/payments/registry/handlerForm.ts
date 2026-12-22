/** One editable argument of a handler, plain data so the admin draws it without knowing the provider. */
export type HandlerField = {
  name: string
  label: string
  kind: "string" | "optionalString" | "int" | "optionalInt" | "select"
  options?: { value: string; label: string }[]
  min?: number
  max?: number
  maxLength?: number
  /** Regular expression source the value must match, with the sentence shown when it does not. */
  pattern?: string
  patternHint?: string
  /** Strip spaces and upper-case before validating. */
  compact?: boolean
  defaultValue?: string
  /** An integer in minor units, edited as an amount in the channel's currency. */
  money?: boolean
  hint?: string
}

/** Kept in the encrypted vault and merged into the arguments by name just before a call. */
export type HandlerCredential = { name: string; label: string; hint?: string }

/** How the admin offers a handler; the argument schema still validates every write. */
export type HandlerForm = {
  label: string
  description: string
  fields: HandlerField[]
  credentials?: HandlerCredential[]
  /** Set when the provider has to be told where to send its events; names them if it asks. */
  webhookEvents?: string[]
}

/** The mode switch every provider with a test environment shares. */
export const modeField: HandlerField = {
  name: "mode",
  label: "Mode",
  kind: "select",
  defaultValue: "sandbox",
  options: [
    { value: "sandbox", label: "Test" },
    { value: "live", label: "Live" },
  ],
  hint: "Test takes no real money. The keys must belong to the same mode.",
}
