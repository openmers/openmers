/** How the button looks; nothing saved yet means the shop's own colours and words. */
export default async (_, { store }) => {
  const saved = await store("records.get", { type: "settings", key: "look" })
  return saved?.data ?? { text: "", style: "filled", color: null }
}
