import type { admin } from "../admin"
import type { ProcedureCall } from "./procedure"

// Types for whoever writes the functions of a small app in TypeScript. They describe `shopGate.ts` of the API and
// hold no code of their own.

export type AppRecord<Data = unknown> = {
  key: string
  data: Data
  version: number
  /** In milliseconds; the record is gone after it. */
  expiresAt: number | null
}

type RecordKey = { type: string; key: string }
type RecordData = RecordKey & { data: unknown; expiresAt?: number | null }

/** One text, or one for each language of the shop. */
type Words = string | Record<string, string>

/** The call `orders.get` in the tree of the Admin API. */
type At<Tree, Path extends string> = Path extends `${infer Area}.${infer Rest}`
  ? Area extends keyof Tree
    ? At<Tree[Area], Rest>
    : never
  : Path extends keyof Tree
    ? Tree[Path]
    : never

/** The only way from a function to the shop; a refusal is thrown as an `Error`. */
export type AppStore = {
  <Data = unknown>(call: "records.get", input: RecordKey): Promise<AppRecord<Data> | null>
  /** Up to 100 in the order of their keys; `after` is the last key of the page before. */
  <Data = unknown>(
    call: "records.list",
    input: { type: string; prefix?: string; after?: string; limit?: number },
  ): Promise<AppRecord<Data>[]>
  (call: "records.put" | "records.claim", input: RecordData): Promise<null>
  (call: "records.update", input: RecordData & { ifVersion: number }): Promise<{ version: number }>
  (call: "records.remove", input: RecordKey): Promise<null>
  (call: "shop"): Promise<{ currency: string; lang: string; timeZone: string }>
  /** Who uses the page in the admin; `null` when an event, the clock or a visitor runs the function. */
  (call: "me"): Promise<{ id: string; name: string } | null>
  /** The signed-in customer a visitor's run is for. */
  (call: "customer"): Promise<{ id: string } | null>
  (
    call: "fetch",
    input: {
      url: string
      method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
      headers?: Record<string, string>
      body?: unknown
    },
  ): Promise<{
    status: number
    contentType: string
    location: string | null
    text: string
    /** The answer was longer than what is read of it. */
    cut: boolean
  }>
  /** Services of `app.json`, with whether the key of each one is saved. */
  (call: "services"): Promise<{ host: string; key: string | null; ready: boolean }[]>
  /** Whether the app can send the shop's text messages now; needs `sms` in `app.json`. */
  (call: "sms.ready", input: { ready: boolean }): Promise<null>
  (
    call: "orderInfo.put",
    input: { order: string; info: { label: Words; value: string }[] },
  ): Promise<{ saved: boolean }>
  (
    call: "mail.send",
    input: { key: string; subject: Words; text: Words } & (
      | { order: string }
      | { customer: string }
    ),
  ): Promise<{ queued: boolean }>
  (
    call: "credit.give",
    input: { key: string; customer: string; amount: number; reason: Words },
  ): Promise<{ given: boolean }>
  /** Every other name is a call of the Admin API. */
  <Path extends string>(
    call: Path,
    ...input: Parameters<ProcedureCall<At<typeof admin, Path>>>
  ): ReturnType<ProcedureCall<At<typeof admin, Path>>>
}

/** Default export of a function's file. */
export type AppFunction<Input = unknown, Output = unknown> = (
  input: Input,
  context: { store: AppStore; log(...parts: unknown[]): void },
) => Output | Promise<Output>

/** What an event hands to a function; `data` holds public ids. */
export type AppEvent<Data = { order: string }> = { id: string; event: string; data: Data }

/** One message for the function named in `sms.send`. The same `id` can come twice and must be sent once. */
export type SmsInput = {
  id: string
  /** E.164, e.g. `+905551112233`. */
  to: string
  text: string
  /** Advertising goes only to people who agreed to it. */
  kind: "info" | "marketing"
}

/** The provider's id of the message, or why this number never gets it. Throw to have it tried again. */
export type SmsAnswer = { id: string } | { refused: string }

/** The order a checkout rule is asked about. */
export type CheckoutInput<Field extends string = string> = {
  cart: string
  lang: string
  currency: string
  /** In minor units. */
  total: number
  paymentMethod: string
  holdUntil: number
  email: string | null
  lines: { variant: string; sku: string; name: string; quantity: number }[]
  fields: Partial<Record<Field, string>>
}

/** `null` lets the order through. */
export type CheckoutVerdict = { message: string; field?: string } | null
