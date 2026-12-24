import { jsonRecord } from "../queries/jsonRecord"

export type HistoryRow = Record<string, unknown>
type Found = { kind: string; text?: string | null; amount?: number }

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null)

/** An `order_events` row as a history entry; kinds written by apps are left out. */
export function fromEvent(row: HistoryRow): Found | null {
  const data = jsonRecord(row.data)
  switch (row.kind) {
    case "placed":
    case "amended":
    case "released":
      return { kind: row.kind }
    case "held":
      return { kind: "held", text: text(data?.reason) }
    case "state":
      return { kind: String(row.to_state), text: text(data?.reason) }
    case "payment.duplicate":
      return { kind: "payment_duplicate" }
    default:
      return null
  }
}

const RETURN_STATES = ["requested", "approved", "received", "rejected"]

/** An audit row as a history entry; `null` for what the events or the money rows already tell. */
export function fromAudit(row: HistoryRow): Found | null {
  const after = jsonRecord(row.after) ?? {}
  switch (row.entity_type) {
    case "order":
      if (row.action === "orders:create") return { kind: "created_by_hand" }
      if (row.action === "payments:confirm_transfer") return { kind: "transfer_confirmed" }
      if (after.shippingAddressFields) return { kind: "address_changed" }
      return after.customerLink ? { kind: "customer_link" } : null
    case "order_tag":
      return {
        kind: row.action === "orders:tag.add" ? "tag_added" : "tag_removed",
        text: text(after.tag),
      }
    case "fulfillment":
      if ("trackingNumber" in after) {
        const parcel = [after.carrier, after.trackingNumber].filter(Boolean).join(" ")
        return { kind: "shipment_tracking", text: parcel }
      }
      // made as `state`, moved on as `from`/`to`
      return { kind: `shipment_${after.to ?? "created"}` }
    case "return": {
      const state = String(after.to ?? after.state)
      return RETURN_STATES.includes(state) ? { kind: `return_${state}` } : null
    }
    case "payment": {
      const amount = Number(after.amount)
      if (row.action === "payments:capture") return { kind: "payment_captured", amount }
      return row.action === "payments:release" ? { kind: "payment_released", amount } : null
    }
    default:
      return null
  }
}
