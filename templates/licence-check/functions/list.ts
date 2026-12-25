import type { AppFunction } from "@openmers/app"
import type { Sale } from "../lib/register"

const list: AppFunction = (_input, { store }) => store<Sale>("records.list", { type: "sale" })

export default list
