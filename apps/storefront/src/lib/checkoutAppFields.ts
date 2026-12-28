import type { ShopClient } from "./api"

export type CheckoutAppField = Awaited<
  ReturnType<ShopClient["checkout"]["fields"]>
>["items"][number]

// Fields the shop's own apps add to the order form. Their inputs are named by this prefix and the field's id.
const PREFIX = "app:"

export const appFieldName = (id: string) => `${PREFIX}${id}`

/** What the buyer filled in, by field id; empty ones are left out. */
export function readAppFields(formData: FormData): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [name, value] of formData) {
    if (!name.startsWith(PREFIX) || typeof value !== "string" || value.trim() === "") continue
    fields[name.slice(PREFIX.length)] = value.trim()
  }
  return fields
}

// Answers given with the address wait in a cookie each until the order is placed: together they could outgrow one.
const COOKIE = "om_field."
const ID = /^[a-z0-9-]{1,60}\.[a-zA-Z][a-zA-Z0-9_-]{0,39}$/
const MAX_LENGTH = 200

export function answersInCookies(headers: Headers): Record<string, string> {
  const answers: Record<string, string> = {}
  for (const part of (headers.get("cookie") ?? "").split(/;\s*/)) {
    const [name = "", value = ""] = part.split("=")
    const id = name.startsWith(COOKIE) ? name.slice(COOKIE.length) : ""
    if (!ID.test(id)) continue
    try {
      answers[id] = decodeURIComponent(value)
    } catch {
      // not written by us
    }
  }
  return answers
}

/** Keeps exactly `answers`: what an earlier form said and this one does not is forgotten. */
export function answerCookies(headers: Headers, answers: Record<string, string>): string[] {
  const cookie = (id: string, value: string, age: number) =>
    `${COOKIE}${id}=${encodeURIComponent(value)}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax`
  const kept = Object.entries(answers).filter(
    ([id, value]) => ID.test(id) && value.length <= MAX_LENGTH,
  )
  const gone = Object.keys(answersInCookies(headers)).filter(
    (id) => !kept.some(([name]) => name === id),
  )
  return [
    ...kept.map(([id, value]) => cookie(id, value, 86_400)),
    ...gone.map((id) => cookie(id, "", 0)),
  ]
}

/** What the fields hold: what the form that is shown again said, else what an earlier step kept. */
export function shownAnswers(headers: Headers, form?: FormData): Record<string, string> {
  const action = form?.get("action")
  return form && (action === "address" || action === "place")
    ? readAppFields(form)
    : answersInCookies(headers)
}

/**
 * Which fields the payment step asks, and which it only carries along. A field of the address is asked there
 * when nobody asked it before (`collected`), when it still lacks an answer, or when it stopped the order.
 */
export function paymentFields(
  fields: CheckoutAppField[],
  answers: Record<string, string>,
  { collected, refused }: { collected: boolean; refused: string | null },
) {
  const asked = fields.filter(
    ({ id, place, required }) =>
      place === "payment" || collected || id === refused || (required && !answers[id]),
  )
  const carried = fields.filter((field) => !asked.includes(field) && answers[field.id])
  return { asked, carried }
}

/** Answers given with the address, as the finished step sums them up. */
export function answerLines(fields: CheckoutAppField[], answers: Record<string, string>): string[] {
  return fields.flatMap(({ id, place, label, type, options }) => {
    const value = answers[id]
    if (place === "payment" || !value) return []
    if (type === "checkbox") return [label]
    return [`${label}: ${options.find((option) => option.value === value)?.label ?? value}`]
  })
}

/** The order form as it was sent, to show it again when the order needs one more answer. */
export type KeptOrderForm = {
  paymentMethod: string
  note: string
  consents: string[]
}

export function keepOrderForm(formData: FormData): KeptOrderForm {
  const text = (name: string) => {
    const value = formData.get(name)
    return typeof value === "string" ? value : ""
  }
  return {
    paymentMethod: text("paymentMethod"),
    note: text("note"),
    consents: formData.getAll("consents").map(String),
  }
}
