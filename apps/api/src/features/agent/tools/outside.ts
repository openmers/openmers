import { hostAllowed, listServiceKeys, outsideTarget, type Platform } from "@openmers/core"
import { stripAttachmentBlock } from "../attachment"
import type { ChatMessage } from "../providers/types"

const DOMAIN = /(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+/gi

const hostOf = (args: string): string | null => {
  try {
    return outsideTarget(JSON.parse(args)).host
  } catch {
    return null
  }
}

/** Hosts this chat already agreed to: named by the admin, or an earlier request that was let through. */
function agreedHosts(history: readonly ChatMessage[]): string[] {
  const refused = new Set(
    history.flatMap((message) =>
      message.role === "tool" && !message.content.startsWith('{"data"')
        ? [message.tool_call_id]
        : [],
    ),
  )
  return history.flatMap((message) => {
    if (message.role === "user" && typeof message.content === "string") {
      // a file's text is not the admin's own words
      const { text } = stripAttachmentBlock(message.content)
      return (text.match(DOMAIN) ?? []).flatMap((name) => {
        const host = name.toLowerCase()
        return [host, `*.${host}`]
      })
    }
    if (message.role !== "assistant") return []
    return (message.tool_calls ?? [])
      .filter((call) => call.function.name.startsWith("web_") && !refused.has(call.id))
      .flatMap((call) => hostOf(call.function.arguments) ?? [])
  })
}

/**
 * Reading an address can carry shop data out in the address itself, and what the model reads can tell it to
 * do that. So a host nobody named yet waits for the admin once.
 */
export async function readsNewHost(
  p: Pick<Platform, "db">,
  name: string,
  args: string,
  history: readonly ChatMessage[],
): Promise<boolean> {
  if (name !== "web_get") return false
  const host = hostOf(args)
  // a bad address is refused by the tool itself
  if (host === null || hostAllowed(host, agreedHosts(history))) return false
  // the documentation of `api.example.com` usually sits on `example.com`
  return !(await listServiceKeys(p)).some((key) =>
    key.hosts.some((saved) => hostAllowed(host, [saved]) || saved.endsWith(`.${host}`)),
  )
}
