import { type Locale, localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { AutomationKind } from "./types"

type Mail = { subject: string; body: string }
type Text = (inputs: object, options: { locale: Locale }) => string

/** Subject, title, text and the words of the link to the shop. */
const TEXTS: Record<AutomationKind, readonly [Text, Text, Text, Text]> = {
  welcome: [m.auto_welcome_subject, m.auto_welcome_title, m.auto_welcome_text, m.auto_welcome_link],
  first_order: [
    m.auto_first_order_subject,
    m.auto_first_order_title,
    m.auto_first_order_text,
    m.auto_first_order_link,
  ],
  second_order: [
    m.auto_second_order_subject,
    m.auto_second_order_title,
    m.auto_second_order_text,
    m.auto_second_order_link,
  ],
  win_back: [
    m.auto_win_back_subject,
    m.auto_win_back_title,
    m.auto_win_back_text,
    m.auto_win_back_link,
  ],
}

/** The built-in text in the shop's language; English where there is none. */
export function defaultMail(kind: AutomationKind, lang: string): Mail {
  const [subject, title, text, link] = TEXTS[kind].map((write) =>
    write({}, { locale: localeOf(lang) }),
  )
  return {
    subject: subject ?? "",
    body: `<h2>${title}</h2><p>${text}</p><p><a href="/">${link}</a></p>`,
  }
}
