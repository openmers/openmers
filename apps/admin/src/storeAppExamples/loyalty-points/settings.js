import { rules } from "./card.js"

export default async (_input, { store }) => ({
  ...(await rules(store)),
  currency: (await store("shop")).currency,
})
