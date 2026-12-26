import type { AppFunction, AppRecord } from "@openmers/app"
import type { Link } from "../lib/link"
import type { Look } from "../lib/look"
import look from "./look"

const PAGE = 100
const PAGES = 50
/** The green of WhatsApp, where most links go. */
const SUGGESTED = "#25d366"

export type ListedLink = Omit<Link, "lines"> & { code: string; items: number; pieces: number }
export type Links = {
  look: Look
  suggested: string
  totals: { links: number; opened: number; taken: number }
  newest: ListedLink[]
}

/** All the staff's page shows: links that still work, with their totals, and how the button looks. */
const links: AppFunction<unknown, Links> = async (input, tools) => {
  const { store } = tools
  const all: AppRecord<Link>[] = []
  for (let page = 0; page < PAGES; page += 1) {
    const after = all.at(-1)?.key
    const found = await store<Link>("records.list", { type: "link", after, limit: PAGE })
    all.push(...found)
    if (found.length < PAGE) break
  }
  const sum = (what: "opened" | "taken") => all.reduce((total, { data }) => total + data[what], 0)
  const newest = all.sort((a, b) => b.data.at - a.data.at).slice(0, 50)
  return {
    look: await look(input, tools),
    suggested: SUGGESTED,
    totals: { links: all.length, opened: sum("opened"), taken: sum("taken") },
    newest: newest.map(({ key, data: { lines, ...data } }) => ({
      code: key,
      items: lines.length,
      pieces: lines.reduce((total, { quantity }) => total + quantity, 0),
      ...data,
    })),
  }
}

export default links
