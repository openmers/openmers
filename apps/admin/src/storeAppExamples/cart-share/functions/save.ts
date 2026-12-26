import type { AppFunction } from "@openmers/app"
import type { Look } from "../lib/look"

const STYLES = ["filled", "outline", "plain"] as const

/** Saves how the button looks. */
const save: AppFunction<Partial<Look> | null, Look> = async (input, { store }) => {
  const text = String(input?.text ?? "").trim()
  if (text.length > 40) throw new Error("The text of the button has at most 40 characters")
  const style = STYLES.find((known) => known === input?.style)
  if (!style) throw new Error("Unknown style")
  const color = input?.color ?? null
  if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Unknown color")
  const data: Look = { text, style, color }
  await store("records.put", { type: "settings", key: "look", data })
  return data
}

export default save
