import type { AppRecord, AppStore } from "@openmers/app"

export type Line = { variant: string; quantity: number }

/** A shared cart, and what came of it. Its key is the code in the link. */
export type Link = { lines: Line[]; at: number; opened: number; taken: number }

/** How the button looks. `color: null` is the shop's own. */
export type Look = { text: string; style: "filled" | "outline" | "plain"; color: string | null }

const DAY = 86_400_000
/** A link works this long after it was last shared. */
export const lasts = () => Date.now() + 90 * DAY

/** The link of a code a visitor sent, or null. */
export async function linkOf(store: AppStore, code: unknown): Promise<AppRecord<Link> | null> {
  if (typeof code !== "string" || !/^[\w-]{12}$/.test(code)) return null
  return store<Link>("records.get", { type: "link", key: code })
}

type Change = Pick<AppRecord<Link>, "data" | "expiresAt">

/** Changes a link others may change at the same moment. */
export async function change(
  store: AppStore,
  code: unknown,
  edit: (link: Change) => Change,
): Promise<void> {
  for (let turn = 0; ; turn += 1) {
    const link = await linkOf(store, code)
    if (!link) return
    try {
      await store("records.update", {
        type: "link",
        key: link.key,
        ifVersion: link.version,
        ...edit(link),
      })
      return
    } catch (error) {
      if (turn === 4) throw error
    }
  }
}

export const count = (store: AppStore, code: unknown, what: "opened" | "taken") =>
  change(store, code, ({ data, expiresAt }) => ({
    data: { ...data, [what]: data[what] + 1 },
    expiresAt,
  }))
