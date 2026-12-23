import { all, clock } from "./times.js"

/** Appointments from today on, the next one first. */
export default async (_input, { store }) => {
  const today = (await clock(store)).slice(0, 10)
  const slots = await all(store, "slot")
  return slots
    .map(({ data }) => data)
    .filter(({ order, start }) => order && start >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
}
