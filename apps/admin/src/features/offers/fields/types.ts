import type { LucideIcon } from "@openmers/ui/icons"

export type Config = Record<string, unknown>

type Base = {
  key: string
  label: string
  hint?: string
  /** Whether it is shown; `root` is the whole config when the field is in a list. */
  when?: (config: Config, root: Config) => boolean
}

/** One setting of a sales tool, and how the form asks for it. */
export type OfferField =
  /** `wide`: takes the whole row. */
  | (Base & { type: "text"; max: number; long?: boolean; wide?: boolean })
  | (Base & { type: "switch" })
  /** A list of short texts, one per line. */
  | (Base & { type: "lines" })
  | (Base & { type: "image" })
  | (Base & { type: "color" })
  | (Base & { type: "countdown" })
  | (Base & { type: "number"; min: number; max: number; optional?: boolean })
  /** Minor units of the shop's own currency. */
  | (Base & { type: "money" })
  /** Basis points, asked in percent. */
  | (Base & { type: "percent" })
  | (Base & { type: "choice"; options: { value: string; label: string }[] })
  | (Base & {
      type: "records"
      of: "product" | "variant" | "collection" | "country"
      single?: boolean
    })
  | (Base & {
      type: "list"
      /** One of them, for a row that says nothing itself. */
      row: string
      fields: OfferField[]
      add: string
      start: Config
      max: number
      /** What a closed row tells beside its name. */
      badges?: (row: Config, root: Config) => string[]
      /** Color the row has in the shop. */
      color?: (index: number) => string
    })

/** The parts an editor is divided into. */
export type OfferTab =
  | "trigger"
  | "content"
  | "rewards"
  | "discount"
  | "visibility"
  | "style"
  | "more"

/** One card of settings. */
export type OfferFieldGroup = {
  title: string
  hint?: string
  icon: LucideIcon
  tab: OfferTab
  /** Only with this step of the flow. */
  step?: string
  fields: OfferField[]
  when?: (config: Config) => boolean
}

export const filled = (key: string) => (config: Config) => Boolean(config[key])
export const is = (key: string, value: unknown) => (config: Config) => config[key] === value

/** A discount as a badge says it; amounts are left to the opened row. */
export const percentOff = (row: Config, field = "discount") =>
  row[field] === "percent" ? [`-${Number(row.bp) / 100}%`] : []
