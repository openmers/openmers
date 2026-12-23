export default async (_input, { store }) => {
  const { items } = await store("products.list", { limit: 100 })
  return items.map(({ publicId, name }) => ({ id: publicId, name }))
}
