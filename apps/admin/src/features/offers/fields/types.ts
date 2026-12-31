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
  | (Base & { type: "text"; max: number; long?: boolean })
  | (Base & { type: "switch" })
  | (Base & { type: "color" })
  | (Base & { type: "countdown" })
  | (Base & { type: "number"; min: number; max: number })
  /** Minor units of the shop's own currency. */
  | (Base & { type: "money" })
  /** Basis points, asked in percent. */
  | (Base & { type: "percent" })
  | (Base & { type: "choice"; options: { value: string; label: string }[] })
  | (Base & { type: "records"; of: "product" | "variant" | "collection"; single?: boolean })
  | (Base & { type: "list"; fields: OfferField[]; add: string; start: Config; max: number })

export type OfferFieldGroup = { title: string; fields: OfferField[] }

export const filled = (key: string) => (config: Config) => Boolean(config[key])
export const is = (key: string, value: unknown) => (config: Config) => config[key] === value
