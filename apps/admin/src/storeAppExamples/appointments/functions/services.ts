import type { AppFunction } from "@openmers/app"
import { all, type Service } from "../lib/records"

const services: AppFunction = (_input, { store }) => all<Service>(store, "service")

export default services
