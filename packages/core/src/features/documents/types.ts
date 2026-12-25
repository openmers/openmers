import { documentKinds } from "@openmers/db"
import type { OrderView } from "../orders"

/** Printable documents generated from an order; the official invoice lives in the e-invoice app. */
export { documentKinds }

export type DocumentKind = (typeof documentKinds)[number]

export type DocumentResult = { html: string; filename: string }

export type DocumentInput = {
  kind: DocumentKind
  order: OrderView
  /** Customer-facing channel name printed in the header. */
  channelName: string
  /** Channel IANA time zone for printed dates; empty or invalid falls back to UTC. */
  timezone?: string
  /** Store address and logo from the settings; absent or empty prints nothing. */
  store?: DocumentStore
  /** Order line id to its shelf names; printed on the packing slip. */
  bins?: ReadonlyMap<string, string>
  /** The shop's own version of the document; absent prints the built-in one. */
  template?: string
}

export type DocumentStore = { address: string; logoUrl: string | null }
