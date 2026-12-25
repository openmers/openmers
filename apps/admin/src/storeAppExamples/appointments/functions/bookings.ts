import type { AppFunction } from "@openmers/app"
import { all, type Booking, isBooked, type Slot } from "../lib/records"
import { clock } from "../lib/times"

/** Appointments from today on, the next one first. */
const bookings: AppFunction<unknown, Booking[]> = async (_input, { store }) => {
  const today = (await clock(store)).slice(0, 10)
  const slots = await all<Slot>(store, "slot")
  return slots
    .map(({ data }) => data)
    .filter(isBooked)
    .filter(({ start }) => start >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
}

export default bookings
