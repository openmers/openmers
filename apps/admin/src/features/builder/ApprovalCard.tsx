import { Badge, Button, formatMoney, Text } from "@openmers/ui"
import { Check, X } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { type PriceChange, PriceChanges } from "./PriceChanges"
import { toolStep } from "./toolStep"

type Risk = "read" | "write" | "destructive" | "money" | "external"

/** The parts of a pending tool call the card needs; matches the `sessions.get` view. */
export type ApprovalCall = {
  callId: string
  name: string
  input: string
  status: string
  risk?: Risk
  parsedInput?: Record<string, unknown> | null
  /** What people call the record: a product name, an order number. */
  subject?: string | null
  currency?: string | null
  prices?: PriceChange[]
}

const riskColor = { destructive: "red", money: "orange", external: "purple" } as const

/** What these do in plain words, instead of the general warning. */
const NOTES: Record<string, { text: string; harmless?: boolean }> = {
  prices_set: {
    text: m.the_shop_sells_at_these_prices_once_you(),
  },
  web_get: {
    text: m.the_agent_wants_to_read_this_address_which(),
    harmless: true,
  },
  notifications_service_try: {
    text: m.sends_one_sample_order_e_mail_to_you(),
    harmless: true,
  },
  notifications_service_use: {
    text: m.every_e_mail_of_the_shop_goes_out(),
  },
}

const REFERENCE_KEYS = new Set(["id", "orderId", "publicId", "paymentId"])

function parseInput(call: ApprovalCall): Record<string, unknown> {
  if (call.parsedInput) return call.parsedInput
  try {
    const value = JSON.parse(call.input) as unknown
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function label(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (s) => s.toUpperCase())
    .trim()
}

function fieldValue(value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return JSON.stringify(value)
}

/** Card for a destructive/money/external call parked until the user decides. */
export function ApprovalCard({
  call,
  busy,
  onApprove,
  onReject,
}: {
  call: ApprovalCall
  busy?: boolean
  onApprove: (callId: string) => void
  onReject: (callId: string) => void
}) {
  const input = parseInput(call)
  const count = Array.isArray(input.items) ? input.items.length : 0
  const risk = call.risk ?? "destructive"
  const note = Object.hasOwn(NOTES, call.name) ? NOTES[call.name] : undefined
  const amount = input.amount
  const currency = typeof input.currency === "string" ? input.currency : call.currency
  const referenceKey = [...REFERENCE_KEYS].find((key) => input[key] !== undefined)
  const rest = Object.entries(input).filter(
    ([key]) => key !== "amount" && key !== "currency" && key !== referenceKey,
  )

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <Text size="small" weight="plus">
            {toolStep(call.name, false)}
          </Text>
          <Text size="xsmall" family="mono" className="truncate text-muted-foreground">
            {call.name}
          </Text>
        </div>
        <Badge color={riskColor[risk as keyof typeof riskColor] ?? "red"}>{risk}</Badge>
      </div>
      {call.subject ? <Text weight="plus">{call.subject}</Text> : null}
      {call.prices && call.currency ? (
        <PriceChanges prices={call.prices} currency={call.currency} count={count} />
      ) : (
        <div className="flex flex-col gap-1">
          {amount !== undefined && (
            <div className="flex items-baseline gap-2">
              <Text size="small" className="text-muted-foreground">
                {m.amount()}
              </Text>
              <Text size="small" weight="plus">
                {currency && typeof amount === "number"
                  ? formatMoney(amount, currency)
                  : fieldValue(amount)}
              </Text>
            </div>
          )}
          {referenceKey && (
            <div className="flex items-baseline gap-2">
              <Text size="small" className="text-muted-foreground">
                {label(referenceKey)}
              </Text>
              <Text size="small" weight="plus" family="mono">
                {fieldValue(input[referenceKey])}
              </Text>
            </div>
          )}
          {rest.map(([key, value]) => (
            <div key={key} className="flex items-baseline gap-2">
              <Text size="small" className="text-muted-foreground">
                {label(key)}
              </Text>
              <Text size="small" family="mono">
                {fieldValue(value)}
              </Text>
            </div>
          ))}
        </div>
      )}
      <Text size="small" className="text-muted-foreground">
        {note?.text ?? m.this_cannot_be_undone()}
      </Text>
      {/* shortcut: no bulk preview ("47 products will change") or 2FA re-prompt above a money threshold yet. */}
      <div className="flex gap-2">
        <Button
          type="button"
          size="small"
          variant={note?.harmless ? "primary" : "danger"}
          disabled={busy}
          onClick={() => onApprove(call.callId)}
        >
          <Check aria-hidden size={14} />
          {m.approve()}
        </Button>
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={busy}
          onClick={() => onReject(call.callId)}
        >
          <X aria-hidden size={14} />
          {m.reject()}
        </Button>
      </div>
    </div>
  )
}
