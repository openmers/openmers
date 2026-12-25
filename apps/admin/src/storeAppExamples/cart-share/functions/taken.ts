import type { AppFunction } from "@openmers/app"
import { count } from "../lib/link"

/** Someone put a shared cart into their own. */
const taken: AppFunction<{ code?: unknown } | null> = (input, { store }) =>
  count(store, input?.code, "taken")

export default taken
