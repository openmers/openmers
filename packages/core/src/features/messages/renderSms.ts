import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import type { DeliveryOptions } from "../notify"
import type { MessageScene } from "./render"
import { chatText, renderChat } from "./renderText"

/** Longer ones are refused by some companies, and cost six messages and more. */
const TEXT_MAX = 850
const UNICODE_MAX = 390

/** Signs that would turn the whole text into Unicode, and with it into more than twice as many messages. */
const PLAIN: Record<string, string> = {
  "•": "-",
  "–": "-",
  "—": "-",
  "…": "...",
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "\u00a0": " ",
  "\u202f": " ",
}
const inPlainSigns = (text: string) =>
  text
    .replace(/₺\s?([\d.,]+)/g, "$1 TL")
    .replace(/[•–—…‘’“”\u00a0\u202f]/g, (sign) => PLAIN[sign] ?? sign)

/** A message as an SMS: its texts, products by name and links written out; pictures are left out. */
export async function renderSms(
  p: Pick<Platform, "db" | "batch" | "storage">,
  blocks: readonly MessageBlock[],
  scene: MessageScene,
  options: Pick<DeliveryOptions, "urls"> & { campaign?: string; stop: string },
): Promise<string> {
  const chat = await renderChat(p, blocks, scene, { ...options, source: "sms" })
  const buttons = chat.buttons.map(
    ({ label, url, tail }) => `${label}: ${url.replace("{{1}}", tail ?? "")}`,
  )
  const stop = m.sms_stop({ link: options.stop }, { locale: localeOf(chat.lang) })
  return inPlainSigns(
    [chatText(chat), ...buttons, stop].filter((part) => part.trim() !== "").join("\n"),
  )
}

const GSM = /^[\n\r\x20-\x5f\x61-\x7e£¥èéùìòÇØøÅåÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]*$/
const TURKISH = /[çğışĞİŞ]/g
/** Letters in one message alone, and in each of several joined ones. */
const SIZES = { gsm: [160, 153], turkish: [155, 149], unicode: [70, 67] } as const

function alphabetOf(text: string): keyof typeof SIZES {
  if (GSM.test(text)) return "gsm"
  return GSM.test(text.replace(TURKISH, "")) ? "turkish" : "unicode"
}

/** How many messages a text is charged as, by the usual count; a company may add letters of its own. */
export function smsCount(text: string): number {
  const [one, joined] = SIZES[alphabetOf(text)]
  return text.length <= one ? 1 : Math.ceil(text.length / joined)
}

/** What keeps a text from going out by SMS, in words for the admin. */
export function smsProblem(text: string): string | null {
  const max = alphabetOf(text) === "unicode" ? UNICODE_MAX : TEXT_MAX
  return text.length > max ? "the text is too long for an SMS" : null
}
