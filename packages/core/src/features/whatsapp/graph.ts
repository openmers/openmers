import { z } from "zod"
import { assertPublicHttps } from "../apps"
import { WhatsappError, type WhatsappPlatform } from "./types"

// Meta's Graph API, as far as the WhatsApp Cloud API needs it.
export const GRAPH_URL = "https://graph.facebook.com/v27.0"
const TIMEOUT_MS = 20_000

type P = Pick<WhatsappPlatform, "outside">
type Request = {
  method?: "GET" | "POST"
  /** JSON, or the bytes of a file. */
  body?: Record<string, unknown> | Uint8Array<ArrayBuffer>
  headers?: Record<string, string>
}

const refusal = z.object({
  error: z.object({
    code: z.number().optional(),
    error_subcode: z.number().optional(),
    message: z.string().optional(),
    error_user_msg: z.string().nullish(),
    error_data: z.object({ details: z.string().optional() }).nullish().catch(null),
  }),
})

/** The key is wrong, ran out or lacks a right. */
const KEY_CODES = new Set([10, 102, 190, 200])

/** Meta said no; `subcode` tells one reason from another. */
export class GraphRefusal extends WhatsappError {
  constructor(
    code: "INVALID_INPUT" | "NO_ANSWER",
    message: string,
    readonly subcode?: number,
  ) {
    super(code, message)
  }
}

/** One request to Meta; the answer in the expected shape, or its refusal in its own words. */
export async function graph<T>(
  p: P,
  key: string,
  path: string,
  shape: z.ZodType<T>,
  { method = "GET", body, headers = {} }: Request = {},
): Promise<T> {
  if (!p.outside)
    throw new WhatsappError("INVALID_STATE", "this server is not set up to reach other services")
  const { outside } = p
  const file = body instanceof Uint8Array
  let response: Awaited<ReturnType<typeof outside.fetch>>
  try {
    const { url, addresses } = await assertPublicHttps(`${GRAPH_URL}/${path}`, {
      resolve: (host) => outside.resolve(host),
    })
    response = await outside.fetch(
      url.toString(),
      {
        method,
        headers: {
          authorization: `Bearer ${key}`,
          ...(body && !file ? { "content-type": "application/json" } : {}),
          ...headers,
        },
        ...(body ? { body: file ? body : JSON.stringify(body) } : {}),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      addresses,
    )
  } catch {
    throw new WhatsappError("NO_ANSWER", "Meta could not be reached")
  }
  let answer: unknown = null
  try {
    answer = JSON.parse(response.text)
  } catch {}
  const read = shape.safeParse(answer)
  if (response.status >= 200 && response.status < 300 && read.success) return read.data
  const error = refusal.safeParse(answer).data?.error
  if (error?.code !== undefined && KEY_CODES.has(error.code))
    throw new GraphRefusal(
      "INVALID_INPUT",
      "Meta refused the access key, or it lacks the rights for WhatsApp",
      error.error_subcode,
    )
  const why =
    error?.error_user_msg || error?.error_data?.details || error?.message || response.status
  throw new GraphRefusal(
    "NO_ANSWER",
    `Meta answered: ${String(why).slice(0, 300)}`,
    error?.error_subcode,
  )
}

/** An id of Meta's; it becomes part of an address. */
export const metaId = z.string().regex(/^\d{5,30}$/)
export const done = z.object({ success: z.literal(true) })
