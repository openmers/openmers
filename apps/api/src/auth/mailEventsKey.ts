import { constantTimeEqual } from "@openmers/core"

/** Secret part of the address a mail service reports bounces to, derived so nothing is stored. */
export type MailEventsKey = { value(): Promise<string>; matches(given: string): Promise<boolean> }

const encoder = new TextEncoder()

export function createMailEventsKey(authSecret: string): MailEventsKey {
  let made: Promise<string> | undefined
  const value = () => {
    made ??= (async () => {
      const algorithm = { name: "HMAC", hash: "SHA-256" }
      const secret = encoder.encode(`mail-events:${authSecret}`)
      const key = await crypto.subtle.importKey("raw", secret, algorithm, false, ["sign"])
      const mac = await crypto.subtle.sign("HMAC", key, encoder.encode("v1"))
      return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("")
    })()
    return made
  }
  return { value, matches: async (given) => constantTimeEqual(given, await value()) }
}
