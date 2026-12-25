import type { AppFunction } from "@openmers/app"
import { count, type Line, linkOf } from "../lib/link"

/** What is in a shared cart, for the person who opened the link; null when it is over. */
const opened: AppFunction<{ query?: { c?: unknown } } | null, Line[] | null> = async (
  input,
  { store, log },
) => {
  const link = await linkOf(store, input?.query?.c)
  if (!link) return null
  // a missed count is no reason to keep the items from them
  await count(store, link.key, "opened").catch((error) => log(error.message))
  return link.data.lines
}

export default opened
