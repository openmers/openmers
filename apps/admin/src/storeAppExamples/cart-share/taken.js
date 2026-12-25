import { count } from "./link.js"

/** Someone put a shared cart into their own. */
export default (input, { store }) => count(store, input?.code, "taken")
