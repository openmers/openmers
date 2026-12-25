const PAGE = 100
const PAGES = 50
/** The green of WhatsApp, where most links go. */
const SUGGESTED = "#25d366"

/** Links that still work: their totals, and the newest ones. */
export default async (_, { store }) => {
  const all = []
  for (let page = 0; page < PAGES; page += 1) {
    const found = await store("records.list", { type: "link", after: all.at(-1)?.key, limit: PAGE })
    all.push(...found)
    if (found.length < PAGE) break
  }
  const sum = (what) => all.reduce((total, { data }) => total + data[what], 0)
  const newest = all.sort((a, b) => b.data.at - a.data.at).slice(0, 50)
  return {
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
