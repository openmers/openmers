import type { AppFunction, AppRecord } from "@openmers/app"
import type { Booking, Service } from "../lib/records"
import bookings from "./bookings"
import products from "./products"
import services from "./services"

export type Overview = {
  bookings: Booking[]
  services: AppRecord<Service>[]
  products: { id: string; name: string }[]
}

/** All the staff's page shows, in one answer. */
const overview: AppFunction<unknown, Overview> = async (input, tools) => {
  const [booked, offered, sold] = await Promise.all([
    bookings(input, tools),
    services(input, tools),
    products(input, tools),
  ])
  return { bookings: booked, services: offered, products: sold }
}

export default overview
