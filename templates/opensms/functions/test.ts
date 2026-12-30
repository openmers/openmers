import type { AppFunction } from "@openmers/app"
import { toE164 } from "../lib/number"
import { sendOnce } from "../lib/providers"
import { say } from "../lib/words"

/** Sends a real message to the number someone typed. */
const test: AppFunction<string> = async (typed, { store }) => {
  const to = toE164(String(typed))
  if (!to) throw new Error(await say(store, "phone"))
  const message = {
    id: `test-${Date.now()}`,
    to,
    text: await say(store, "test"),
    kind: "info" as const,
  }
  const answer = await sendOnce(store, message, "test")
  if ("refused" in answer) throw new Error(answer.refused)
}

export default test
