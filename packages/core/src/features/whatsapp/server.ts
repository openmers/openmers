import { z } from "zod"
import { AppError, assertPublicHttps } from "../apps"
import { WhatsappError, type WhatsappPlatform } from "./types"

/** An OpenWA server (https://github.com/rmyndharis/OpenWA) and the key it is reached with. */
export type Server = { url: string; key: string }

const TIMEOUT_MS = 20_000

/** One request to the server: https, a public address, no redirect. `null` for an answer without JSON. */
async function call(
  p: Pick<WhatsappPlatform, "outside">,
  server: Server,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  if (!p.outside)
    throw new WhatsappError("INVALID_STATE", "this server is not set up to reach other services")
  const { outside } = p
  try {
    const { url, addresses } = await assertPublicHttps(`${server.url}/api${path}`, {
      resolve: (host) => outside.resolve(host),
    })
    const response = await outside.fetch(
      url.toString(),
      {
        method,
        headers: {
          "x-api-key": server.key,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      addresses,
    )
    let parsed: unknown = null
    try {
      parsed = JSON.parse(response.text)
    } catch {}
    return { status: response.status, body: parsed }
  } catch (error) {
    if (error instanceof AppError)
      throw new WhatsappError(
        "INVALID_INPUT",
        "the address must start with https:// and be reachable from the internet",
      )
    throw new WhatsappError("NO_ANSWER", "the WhatsApp server could not be reached")
  }
}

/** The answer in the expected shape; a refusal in the words of the server. */
async function ask<T>(shape: z.ZodType<T>, ...request: Parameters<typeof call>): Promise<T> {
  const { status, body } = await call(...request)
  if (status === 401 || status === 403)
    throw new WhatsappError("INVALID_INPUT", "the WhatsApp server refused the key")
  const read = shape.safeParse(body)
  if (status >= 200 && status < 300 && read.success) return read.data
  const said = z.object({ message: z.unknown() }).safeParse(body).data?.message
  const why = [said].flat().filter((one) => typeof one === "string")
  throw new WhatsappError(
    "NO_ANSWER",
    `the WhatsApp server answered ${status}${why.length > 0 ? `: ${why.join(", ").slice(0, 200)}` : ""}`,
  )
}

const session = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  name: z.string(),
  status: z.string(),
  phone: z.string().nullish(),
})
const sent = z.object({ messageId: z.string().nullish() })
const anything = z.unknown()

type P = Pick<WhatsappPlatform, "outside">
const path = (id: string, rest = "") => `/sessions/${encodeURIComponent(id)}${rest}`

export const getSession = (p: P, server: Server, id: string) =>
  ask(session, p, server, "GET", path(id))

/** The session of this name, made when it is not there yet. */
export async function openSession(p: P, server: Server, name: string) {
  const known = await ask(z.array(session), p, server, "GET", "/sessions")
  return (
    known.find((one) => one.name === name) ??
    (await ask(session, p, server, "POST", "/sessions", { name }))
  )
}

/** Starting one that runs already is refused, which is as good. */
export const startSession = (p: P, server: Server, id: string) =>
  call(p, server, "POST", path(id, "/start"))

/** The code to scan with the phone, as a PNG data URL; `null` while there is none. */
export async function sessionCode(p: P, server: Server, id: string): Promise<string | null> {
  const { body } = await call(p, server, "GET", path(id, "/qr"))
  const read = z.object({ qrCode: z.string().startsWith("data:image/png;base64,") }).safeParse(body)
  return read.data?.qrCode ?? null
}

export async function endSession(p: P, server: Server, id: string): Promise<void> {
  await call(p, server, "POST", path(id, "/logout"))
  await call(p, server, "DELETE", path(id))
}

/** Asks to be told about answers; one from an earlier connection is replaced. */
export async function listenTo(
  p: P,
  server: Server,
  id: string,
  hook: { url: string; secret: string },
): Promise<void> {
  const hooks = z.array(z.object({ id: z.string(), url: z.string() }))
  const { body } = await call(p, server, "GET", path(id, "/webhooks"))
  for (const old of hooks.safeParse(body).data ?? [])
    if (old.url === hook.url)
      await call(p, server, "DELETE", path(id, `/webhooks/${encodeURIComponent(old.id)}`))
  const wanted = { ...hook, events: ["message.received"] }
  await ask(anything, p, server, "POST", path(id, "/webhooks"), wanted)
}

/** Whether somebody uses WhatsApp with this number. */
export async function hasWhatsapp(p: P, server: Server, id: string, phone: string) {
  const shape = z.object({ exists: z.boolean() })
  const found = await ask(shape, p, server, "GET", path(id, `/contacts/check/${phone.slice(1)}`))
  return found.exists
}

/** The number behind a sender WhatsApp shows only by an id of its own (`…@lid`). */
export async function phoneOf(p: P, server: Server, id: string, contact: string) {
  const { body } = await call(
    p,
    server,
    "GET",
    path(id, `/contacts/${encodeURIComponent(contact)}/phone`),
  )
  return z.object({ phone: z.string().nullable() }).safeParse(body).data?.phone ?? null
}

export async function sendChat(
  p: P,
  server: Server,
  id: string,
  to: { phone: string; text: string; image: string | null },
): Promise<{ providerId: string | null }> {
  const chatId = `${to.phone.slice(1)}@c.us`
  const { messageId } = to.image
    ? await ask(sent, p, server, "POST", path(id, "/messages/send-image"), {
        chatId,
        url: to.image,
        caption: to.text,
      })
    : await ask(sent, p, server, "POST", path(id, "/messages/send-text"), { chatId, text: to.text })
  return { providerId: messageId ?? null }
}
