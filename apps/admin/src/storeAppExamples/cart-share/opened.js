import { count, linkOf } from "./link.js"

/** What is in a shared cart, for the person who opened the link; null when it is over. */
export default async (input, { store, log }) => {
  const link = await linkOf(store, input?.code)
  if (!link) return null
  // a missed count is no reason to keep the items from them
  await count(store, link.key, "opened").catch((error) => log(error.message))
  return link.data.lines
}
