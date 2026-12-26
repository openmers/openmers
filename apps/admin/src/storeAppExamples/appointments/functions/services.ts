import type { AppFunction, AppRecord } from "@openmers/app"
import { all, type Service } from "../lib/records"

const services: AppFunction<unknown, AppRecord<Service>[]> = (_input, { store }) =>
  all<Service>(store, "service")

export default services
