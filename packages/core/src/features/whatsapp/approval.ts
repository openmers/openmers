import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { whatsappTemplates } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import type { Platform } from "../../platform"
import { type ChatMessage, chatProblem, chatText, renderChat, sampleScene } from "../messages"
import { type DeliveryOptions, shopLink } from "../notify"
import { whatsappAccount, whatsappRow } from "./connection"
import { GraphRefusal, graph, metaId } from "./graph"
import { templateName, templateRequest } from "./template"
import { type WhatsappCtx, WhatsappError, type WhatsappPlatform } from "./types"

/** Meta writes to nobody first with a text it has not approved. */
export type Approval = {
  state: "none" | "pending" | "approved" | "rejected" | "paused"
  /** Meta's word for why it was rejected. */
  reason: string | null
}

const NONE: Approval = { state: "none", reason: null }
/** An approved text can be paused later, so Meta is asked again after this long. */
const FRESH_MS = 3_600_000
/** Meta: a text with this name is there already. */
const NAME_TAKEN = 2_388_024
const IMAGE_MAX = 5 * 1024 * 1024

type Urls = DeliveryOptions["urls"]
type RenderPlatform = WhatsappPlatform & Pick<Platform, "batch" | "storage">

const answer = z.object({
  id: z.string(),
  status: z.string(),
  rejected_reason: z.string().nullish(),
})

function stateOf(status: string): Exclude<Approval["state"], "none"> {
  if (status === "APPROVED") return "approved"
  if (status === "REJECTED") return "rejected"
  return status === "PENDING" || status === "IN_APPEAL" ? "pending" : "paused"
}
const reasonOf = (said: string | null | undefined) => (said && said !== "NONE" ? said : null)

const at = (channelId: number, name: string) =>
  and(eq(whatsappTemplates.channelId, channelId), eq(whatsappTemplates.name, name))

/** How far the approval of this text is. Meta is asked while it decides, and now and then later. */
export async function approvalOf(
  p: WhatsappPlatform,
  channelId: number,
  chat: ChatMessage,
  now: number,
): Promise<Approval> {
  const name = await templateName(chat)
  const [row] = await p.db.select().from(whatsappTemplates).where(at(channelId, name)).limit(1)
  if (!row) return NONE
  const known = { state: row.status, reason: row.reason }
  if (row.status === "rejected" || (row.status !== "pending" && now - row.updatedAt < FRESH_MS))
    return known
  try {
    const { token } = await whatsappAccount(p, channelId)
    const said = await graph(p, token, `${row.metaId}?fields=id,status,rejected_reason`, answer)
    const state = stateOf(said.status)
    const reason = reasonOf(said.rejected_reason)
    await p.db
      .update(whatsappTemplates)
      .set({ status: state, reason, updatedAt: now })
      .where(at(channelId, name))
    return { state, reason }
  } catch {
    // Settings → WhatsApp says what is wrong; until then the last answer stands.
    return known
  }
}

const sample = async (
  p: RenderPlatform,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: Urls,
) => renderChat(p, blocks, await sampleScene(p, channelId), { urls })

/** The message as it would arrive, with what stands between it and going out. */
export async function previewWhatsapp(
  p: RenderPlatform,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: Urls,
  now: number,
) {
  const chat = await sample(p, channelId, blocks, urls)
  return {
    text: chatText(chat),
    footer: chat.footer,
    image: chat.image,
    buttons: chat.buttons.map(({ label }) => label),
    problem: chatProblem(chat),
    approval: await approvalOf(p, channelId, chat, now),
  }
}

const REFUSED = {
  none: "send the WhatsApp message to Meta for approval first",
  pending: "Meta has not approved the WhatsApp message yet",
  rejected: "Meta rejected the WhatsApp message, change its text",
  paused: "Meta paused the WhatsApp message, change its text",
} as const

/** Why these messages cannot go out, in words for the admin; null when they can. */
export async function whatsappBlocker(
  p: RenderPlatform,
  channelId: number,
  messages: readonly (readonly MessageBlock[])[],
  options: {
    urls: Urls
    now: number /** One Meta still looks at waits by itself. */
    mayWait?: true
  },
): Promise<string | null> {
  const { urls = {}, now, mayWait } = options
  if (!(await whatsappRow(p, channelId))) return "Connect WhatsApp first"
  if (!(await shopLink(p, urls, channelId, "/")))
    return "The shop has no web address yet, so the links would not work"
  for (const blocks of messages) {
    const chat = await sample(p, channelId, blocks, urls)
    const problem = chatProblem(chat)
    if (problem) return problem
    const { state } = await approvalOf(p, channelId, chat, now)
    if (state !== "approved" && !(mayWait && state === "pending")) return REFUSED[state]
  }
  return null
}

/** Hands the picture to Meta as an example; what comes back stands for it in the request. */
async function exampleImage(p: RenderPlatform, token: string, appId: string, image: string) {
  const root = p.storage.url("public/x").slice(0, -1)
  const file = image.startsWith(root)
    ? await p.storage.get(`public/${decodeURIComponent(image.slice(root.length))}`)
    : null
  if (!file)
    throw new WhatsappError("INVALID_INPUT", "choose the picture from the files of the shop")
  if (file.size > IMAGE_MAX) {
    await file.body.cancel()
    throw new WhatsappError("INVALID_INPUT", "a picture on WhatsApp has 5 MB at most")
  }
  const bytes = new Uint8Array(await new Response(file.body).arrayBuffer())
  const type = /\.png$/i.test(image) ? "image/png" : "image/jpeg"
  const upload = await graph(
    p,
    token,
    `${appId}/uploads?file_length=${bytes.length}&file_type=${type}`,
    z.object({ id: z.string().startsWith("upload:") }),
    { method: "POST" },
  )
  const headers = { authorization: `OAuth ${token}`, file_offset: "0" }
  const sent = { method: "POST" as const, body: bytes, headers }
  return (await graph(p, token, upload.id, z.object({ h: z.string() }), sent)).h
}

/** Hands a text in for approval. One that is there already is not handed in twice. */
export async function submitWhatsapp(
  ctx: WhatsappCtx & { platform: RenderPlatform },
  blocks: readonly MessageBlock[],
  urls: Urls,
): Promise<Approval> {
  const { platform: p, channelId, now } = ctx
  const { token, accountId, appId } = await whatsappAccount(p, channelId)
  if (!(await shopLink(p, urls ?? {}, channelId, "/")))
    throw new WhatsappError(
      "INVALID_STATE",
      "The shop has no web address yet, so the links would not work",
    )
  const chat = await sample(p, channelId, blocks, urls)
  const problem = chatProblem(chat)
  if (problem) throw new WhatsappError("INVALID_INPUT", problem)
  const known = await approvalOf(p, channelId, chat, now)
  if (known.state !== "none") return known

  const name = await templateName(chat)
  const { image } = chat
  const picture = image ? await exampleImage(p, token, appId, image) : null
  const said = await graph(p, token, `${accountId}/message_templates`, answer, {
    method: "POST",
    body: await templateRequest(chat, picture),
  }).catch(async (error: unknown) => {
    if (!(error instanceof GraphRefusal && error.subcode === NAME_TAKEN)) throw error
    // Handed in before the shop was connected anew.
    const found = await graph(
      p,
      token,
      `${accountId}/message_templates?name=${name}&fields=id,status,rejected_reason`,
      z.object({ data: z.array(answer) }),
    )
    if (!found.data[0]) throw error
    return found.data[0]
  })
  const id = metaId.parse(said.id)
  const approval = { state: stateOf(said.status), reason: reasonOf(said.rejected_reason) }
  const row = { metaId: id, status: approval.state, reason: approval.reason, updatedAt: now }
  await p.db
    .insert(whatsappTemplates)
    .values({ channelId, name, ...row, createdAt: now })
    .onConflictDoUpdate({ target: [whatsappTemplates.channelId, whatsappTemplates.name], set: row })
  return approval
}
