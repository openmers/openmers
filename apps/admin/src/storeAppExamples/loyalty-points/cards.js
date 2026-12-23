/** Customers with a card, most points first. */
export default async (_input, { store }) => {
  const cards = []
  for (let after; ; ) {
    const page = await store("records.list", { type: "card", after })
    cards.push(...page)
    if (page.length < 100 || cards.length >= 5000) break
    after = page.at(-1).key
  }
  return cards
    .map(({ key, data }) => ({ customer: key, name: data.name, points: data.points }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 100)
}
