import type { Platform } from "../../platform"
import { AppError, assertPublicHttps } from "../apps"
import { useSecret } from "../secrets"
import { hostAllowed, ServiceError } from "./hosts"
import { listServiceKeys, serviceKeyRef } from "./keys"

const TIMEOUT_MS = 10_000
const KEY = /\{\{\s*(base64:)?([A-Z][A-Z0-9_]{0,63})\s*\}\}/g
/** User name and password of HTTP Basic, each a key of its own: `{{base64:USER:PASSWORD}}`. */
const PAIR = /\{\{\s*base64:([A-Z][A-Z0-9_]{0,63}):([A-Z][A-Z0-9_]{0,63})\s*\}\}/g
/** A key, or a value of the caller by its lowercase name. */
const PLACE = /\{\{\s*(base64:)?([A-Za-z][A-Za-z0-9_]{0,63})\s*\}\}/g

export type OutsideRequest = {
  method: string
  /** `{{KEY_NAME}}`, `{{base64:KEY_NAME}}` or `{{base64:USER_KEY:PASSWORD_KEY}}`, stands for a saved key here, in a header and in the body. */
  url: string
  headers?: Readonly<Record<string, string>>
  /** Text as it is, anything else as JSON. */
  body?: unknown
}

export type OutsideAnswer = {
  status: number
  contentType: string
  /** Where a redirect points; it is not followed. */
  location: string | null
  text: string
  cut: boolean
}

type Encode = (value: string) => string
const plain: Encode = (value) => value
const inJson: Encode = (value) => JSON.stringify(value).slice(1, -1)

/** Hosts and key names of a request, read before anything is sent. */
export function outsideTarget(request: OutsideRequest): { host: string; keys: string[] } {
  let host: string
  try {
    host = new URL(request.url.replaceAll(KEY, "key")).hostname
    // a key in the host name would send the request to an address nobody agreed to
    if (host !== new URL(request.url).hostname) throw new Error("key in host")
  } catch {
    throw new ServiceError("INVALID_INPUT", "not a valid address")
  }
  const text = JSON.stringify([request.url, request.headers ?? {}, request.body ?? null])
  const single = [...text.matchAll(KEY)].map((match) => match[2] ?? "")
  const pairs = [...text.matchAll(PAIR)].flatMap(([, user = "", password = ""]) => [user, password])
  return { host, keys: [...new Set([...single, ...pairs])] }
}

async function keyValues(
  p: Pick<Platform, "db" | "secrets">,
  { host, keys }: { host: string; keys: readonly string[] },
): Promise<Map<string, string>> {
  const values = new Map<string, string>()
  if (keys.length === 0) return values
  const saved = await listServiceKeys(p)
  for (const name of keys) {
    const key = saved.find((entry) => entry.name === name)
    if (!key) throw new ServiceError("NOT_FOUND", `no saved key ${name}; ask the admin for it`)
    if (!hostAllowed(host, key.hosts)) {
      const hosts = key.hosts.join(", ")
      throw new ServiceError("FORBIDDEN", `${name} may only be sent to ${hosts}, not to ${host}`)
    }
    values.set(name, await useSecret(p, serviceKeyRef(key), (value) => value))
  }
  return values
}

/** Takes every form of the values out of a text the service sent back. */
function withoutValues(text: string, values: Iterable<string>): string {
  let out = text
  for (const value of values) {
    for (const form of [value, inJson(value), encodeURIComponent(value), btoa(value)]) {
      out = out.replaceAll(form, "[key]")
    }
  }
  return out
}

/**
 * One request to a service outside the shop: https only, to a public address, at most ten seconds, no
 * redirects. Keys are put in here, only for the hosts they were saved for, and never come back.
 * `content` fills lowercase names in the same pass, so a text from outside that spells a key stays a text.
 */
export async function requestOutside(
  p: Pick<Platform, "db" | "secrets" | "outside">,
  request: OutsideRequest,
  content: Readonly<Record<string, string>> = {},
): Promise<OutsideAnswer> {
  const { outside } = p
  if (!outside) throw new ServiceError("OFF", "this server is not set up to reach other services")
  const target = outsideTarget(request)
  const values = await keyValues(p, target)
  const pairs: string[] = []
  const pair = (match: string, user: string, password: string) => {
    const [name, secret] = [values.get(user), values.get(password)]
    if (name === undefined || secret === undefined) return match
    const joined = btoa(`${name}:${secret}`)
    pairs.push(joined)
    return joined
  }
  const fill = (text: string, encode: Encode) =>
    text
      .replaceAll(PAIR, (match, user, password) => encode(pair(match, user, password)))
      .replaceAll(PLACE, (match, base64: string | undefined, name: string) => {
        const value = values.get(name) ?? (Object.hasOwn(content, name) ? content[name] : undefined)
        if (value === undefined) return match
        return encode(base64 ? btoa(value) : value)
      })
  const isText = typeof request.body === "string"
  const isForm = Object.entries(request.headers ?? {}).some(
    ([name, value]) => name.toLowerCase() === "content-type" && value.includes("urlencoded"),
  )
  const body =
    request.body === undefined || request.body === null
      ? undefined
      : isText
        ? fill(request.body as string, isForm ? encodeURIComponent : plain)
        : fill(JSON.stringify(request.body), inJson)
  const headers: Record<string, string> = { "user-agent": "Openmers", accept: "*/*" }
  if (body !== undefined && !isText) headers["content-type"] = "application/json"
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    headers[name.toLowerCase()] = fill(value, plain)
  }
  try {
    const { url, addresses } = await assertPublicHttps(fill(request.url, encodeURIComponent), {
      resolve: (host) => outside.resolve(host),
    })
    const response = await outside.fetch(
      url.toString(),
      {
        method: request.method,
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      addresses,
    )
    const secrets = [...pairs, ...values.values()]
    const location = response.headers.get("location")
    return {
      status: response.status,
      contentType: response.headers.get("content-type") ?? "",
      location: location && withoutValues(location, secrets),
      text: withoutValues(response.text, secrets),
      cut: response.cut,
    }
  } catch (error) {
    // an error text can repeat the address or a header, and with it the key
    if (error instanceof AppError) {
      throw new ServiceError("INVALID_INPUT", error.message.replace("webhook ", ""))
    }
    const late = error instanceof Error && error.name === "TimeoutError"
    const why = late ? `no answer within ${TIMEOUT_MS / 1000} seconds` : "could not be reached"
    throw new ServiceError("UNREACHABLE", `${target.host}: ${why}`)
  }
}
