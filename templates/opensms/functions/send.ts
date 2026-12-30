import type { AppFunction, SmsAnswer, SmsInput } from "@openmers/app"
import { sendOnce } from "../lib/providers"

/** The shop hands over one message at a time. */
const send: AppFunction<SmsInput, SmsAnswer> = (message, { store }) => sendOnce(store, message)

export default send
