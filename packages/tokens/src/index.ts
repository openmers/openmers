import data from "./tokens.json" with { type: "json" }

export type Tokens = typeof data
export type ColorName = keyof Tokens["colors"]["light"]

export const tokens: Tokens = data
