import { hmacHex } from "../apps"
import type { ChatMessage } from "../messages"

/** WhatsApp names two languages only together with a country. */
const languageOf = (lang: string) => ({ pt: "pt_PT", zh: "zh_CN" })[lang] ?? lang.replace("-", "_")

/** The same text has the same name, whichever campaign or automation it is in. */
export async function templateName({ lang, body, footer, image, buttons }: ChatMessage) {
  const said = [lang, body, footer, image !== null, buttons.map(({ label, url }) => [label, url])]
  return `openmers_${(await hmacHex("whatsapp", JSON.stringify(said))).slice(0, 40)}`
}

/** The request that hands a text in; `picture` is Meta's handle of an example. */
export async function templateRequest(chat: ChatMessage, picture: string | null) {
  const { body, values, footer, buttons } = chat
  const components: unknown[] = []
  if (picture)
    components.push({ type: "HEADER", format: "IMAGE", example: { header_handle: [picture] } })
  const example = values.length > 0 ? { example: { body_text: [values] } } : {}
  components.push({ type: "BODY", text: body, ...example }, { type: "FOOTER", text: footer })
  if (buttons.length > 0)
    components.push({
      type: "BUTTONS",
      buttons: buttons.map(({ label, url, tail }) => ({
        type: "URL",
        text: label,
        url,
        ...(tail === null ? {} : { example: [url.replace("{{1}}", tail)] }),
      })),
    })
  return {
    name: await templateName(chat),
    language: languageOf(chat.lang),
    category: "MARKETING",
    components,
  }
}

/** The request that sends an approved text to one number. */
export async function templateMessage(chat: ChatMessage, phone: string) {
  const { values, image, buttons } = chat
  const text = (one: string) => ({ type: "text", text: one })
  const components: unknown[] = []
  if (image)
    components.push({ type: "header", parameters: [{ type: "image", image: { link: image } }] })
  if (values.length > 0) components.push({ type: "body", parameters: values.map(text) })
  buttons.forEach(({ tail }, index) => {
    if (tail !== null)
      components.push({
        type: "button",
        sub_type: "url",
        index: String(index),
        parameters: [text(tail)],
      })
  })
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phone.slice(1),
    type: "template",
    template: {
      name: await templateName(chat),
      language: { code: languageOf(chat.lang) },
      components,
    },
  }
}
