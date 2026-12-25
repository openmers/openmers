const DAY = 86_400_000
/** A link works this long after it was last shared. */
export const lasts = () => Date.now() + 90 * DAY

/** The link of a code a visitor sent, or null. */
export async function linkOf(store, code) {
  if (typeof code !== "string" || !/^[\w-]{12}$/.test(code)) return null
  return store("records.get", { type: "link", key: code })
}

/** Changes a link others may change at the same moment. */
export async function change(store, code, edit) {
  for (let turn = 0; ; turn += 1) {
    const link = await linkOf(store, code)
    if (!link) return
    const { data, expiresAt } = edit(link)
    try {
      await store("records.update", {
        type: "link",
        key: code,
        data,
        expiresAt,
        ifVersion: link.version,
      })
      return
    } catch (error) {
      if (turn === 4) throw error
    }
  }
}

export const count = (store, code, what) =>
  change(store, code, ({ data, expiresAt }) => ({
    data: { ...data, [what]: data[what] + 1 },
    expiresAt,
  }))
