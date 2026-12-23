// What an outside mail service reports back about a mail: the address does not exist (a permanent
// bounce) or its owner called the mail spam. Every service has its own shape, so the body is read
// by the few field names they share instead of one adapter per service.

export type MailEvent = { email: string; kind: "bounce" | "complaint"; reason: string }

type Json = Record<string, unknown>

const MAX_EVENTS = 1000
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const norm = (value: unknown) =>
  typeof value === "string" ? value.toLowerCase().replace(/[^a-z]/g, "") : ""

const COMPLAINT = /complain|spamreport|^spam$/
/** Names that always mean a permanent failure. */
const HARD = /hardbounce|permanentfail|invalidemail/
/** A plain "bounced"/"failed": permanent only if the event does not say otherwise. */
const MAYBE = /bounce|^failed$/
const SOFT = /soft|transient|temporary|blocked|deferred|delayed|undetermined/

function kindOf(entry: Json, data: Json): MailEvent["kind"] | null {
  const names = [entry.type, entry.event, entry.Type, entry.RecordType, entry.eventType]
  const name = norm(names.find((value) => typeof value === "string"))
  if (COMPLAINT.test(name)) return "complaint"
  if (HARD.test(name)) return "bounce"
  if (!MAYBE.test(name) || SOFT.test(name)) return null
  const bounce = isObject(data.bounce) ? data.bounce : {}
  // Resend: data.bounce.type; Mailgun: severity; SendGrid: type "blocked"; Mailjet: hard_bounce
  const details = [bounce.type, bounce.bounceType, data.severity, data.bounce_type]
  if (name === norm(entry.event)) details.push(entry.type)
  if (data.hard_bounce === false) return null
  return details.some((value) => SOFT.test(norm(value))) ? null : "bounce"
}

function addressesOf(data: Json): string[] {
  const nested = isObject(data.email) ? data.email : null
  const recipient = nested && isObject(nested.recipient) ? nested.recipient.email : undefined
  for (const value of [
    data.to,
    data.recipient,
    data.Email,
    data.email,
    data.Recipient,
    recipient,
  ]) {
    const list = Array.isArray(value) ? value : [value]
    const found = list.filter((item): item is string => typeof item === "string")
    if (found.length > 0) return found
  }
  return []
}

function reasonOf(entry: Json, data: Json): string {
  const bounce = isObject(data.bounce) ? data.bounce : {}
  const texts = [bounce.message, data.reason, data.Description, data.error, data.description]
  const text = texts.find((value): value is string => typeof value === "string" && value !== "")
  return text ?? String(entry.type ?? entry.event ?? entry.Type ?? entry.RecordType)
}

/** The permanent bounces and spam complaints in one webhook body; anything else is left out. */
export function readMailEvents(body: unknown): MailEvent[] {
  const entries = (Array.isArray(body) ? body : [body]).slice(0, MAX_EVENTS)
  return entries.flatMap((raw) => {
    if (!isObject(raw)) return []
    // Mailgun wraps the event, Resend keeps its details under `data`
    const entry = isObject(raw["event-data"]) ? raw["event-data"] : raw
    const data = isObject(entry.data) ? entry.data : entry
    const kind = kindOf(entry, data)
    if (!kind) return []
    const reason = reasonOf(entry, data)
    return addressesOf(data).map((address) => ({
      email: /<([^>]+)>/.exec(address)?.[1] ?? address,
      kind,
      reason,
    }))
  })
}
