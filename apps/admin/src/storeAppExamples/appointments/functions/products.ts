import type { AppFunction } from "@openmers/app"

const products: AppFunction<unknown, { id: string; name: string }[]> = async (_, { store }) => {
  const { items } = await store("products.list", { limit: 100 })
  return items.map(({ publicId, name }) => ({ id: publicId, name: name ?? publicId }))
}

export default products
