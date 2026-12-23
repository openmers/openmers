import { type Platform, readSeen } from "@openmers/core"

const WAIT_MS = 15_000
const EVERY_MS = 500

/**
 * Waits for the admin's browser: the open chat sees this call running, shows the page and reports it
 * (`drafts.seen`). The database carries the answer, as the browser may reach another process.
 */
export async function lookAt(platform: Platform, id: string, waitMs = WAIT_MS) {
  const before = (await readSeen(platform, id))?.at ?? 0
  for (const until = Date.now() + waitMs; Date.now() < until; ) {
    const seen = await readSeen(platform, id)
    if (seen && seen.at > before) return { shown: true, text: seen.text, errors: seen.errors }
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS))
  }
  const message = "The page was not shown: no chat is open in a browser. Say you could not see it."
  return { shown: false, text: "", errors: [message] }
}
