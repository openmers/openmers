import { orders, payments } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { agentToolList, invokerFor } from "./support"

export type CallSubject = { subject: string | null; currency: string | null }

const nameOf = (data: unknown): CallSubject => {
  // `orders.get` wraps the order; translated records keep their names in rows
  const record = ((data as { order?: unknown } | null)?.order ?? data ?? {}) as Record<
    string,
    unknown
  >
  const [translation] = (record.translations ?? []) as { name?: unknown; title?: unknown }[]
  const person = [record.firstName, record.lastName].filter(Boolean).join(" ")
  const found = [record.name, record.title, record.number, translation?.name, translation?.title]
  const label = found.find((value) => typeof value === "string" && value) ?? (person || null)
  const { currency } = record
  return {
    subject: label === null ? null : String(label).slice(0, 120),
    currency: typeof currency === "string" ? currency : null,
  }
}

/**
 * What people call the record a waiting call is about, read as the admin who has to decide: on an approval
 * card an id says nothing. Empty when it cannot be told; the call itself is checked when it runs.
 */
export async function subjectOf(
  context: ApiContext,
  call: { name: string; input: string },
): Promise<CallSubject> {
  try {
    const { id, publicId, orderId } = JSON.parse(call.input) as Record<string, unknown>
    if (call.name.startsWith("payments_") && typeof id === "string") {
      const [row] = await context.platform.db
        .select({ subject: orders.number, currency: payments.currency })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(and(eq(payments.publicId, id), eq(orders.channelId, context.ctx.channel.id)))
        .limit(1)
      return row ?? { subject: null, currency: null }
    }
    const area = call.name.slice(0, call.name.lastIndexOf("_"))
    const reader = agentToolList().find(
      (tool) => tool.name === (orderId ? "orders_get" : `${area}_get`) && tool.risk === "read",
    )
    if (!reader || !(id ?? publicId ?? orderId)) return { subject: null, currency: null }
    const input = orderId ? { id: orderId } : { id, publicId }
    return nameOf(await invokerFor(context)(reader.path, input))
  } catch {
    return { subject: null, currency: null }
  }
}
