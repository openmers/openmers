import {
  automationMessages,
  automationRuns,
  automationSends,
  automations,
  customerProductViews,
  products,
} from "@openmers/db"
import { and, desc, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, sqlStatement } from "../../platform"

/** What marketing automations keep about a customer; the figures of a message lose what they brought. */
export function automationErasureStatements(
  db: Db,
  customerId: number,
  erased: SQL,
): AtomicStatement[] {
  return [customerProductViews, automationRuns].map((table) =>
    db
      .delete(table)
      .where(and(eq(table.customerId, customerId), erased))
      .toSQL(),
  )
}

/** The kept customer goes on where the other one was; where both were on their way, theirs stays. */
export function automationMergeStatements(
  db: Db,
  { keepId, mergeId }: { keepId: number; mergeId: number },
  ok: SQL,
): AtomicStatement[] {
  return [
    ...[customerProductViews, automationRuns].map((table) =>
      sqlStatement(sql`UPDATE OR IGNORE ${table} SET customer_id = ${keepId}
        WHERE ${table.customerId} = ${mergeId} AND ${ok}`),
    ),
    ...automationErasureStatements(db, mergeId, ok),
  ]
}

/** Messages the customer got from automations, newest first, and the product they opened last. */
export async function exportAutomationTraces(
  db: Db,
  customerId: number,
  channelId: number,
  limit: number,
) {
  const [messages, viewedProducts] = await Promise.all([
    db
      .select({
        automation: automations.name,
        subject: automationMessages.subject,
        sentAt: automationSends.sentAt,
      })
      .from(automationSends)
      .innerJoin(automationRuns, eq(automationRuns.id, automationSends.runId))
      .innerJoin(automationMessages, eq(automationMessages.id, automationSends.messageId))
      .innerJoin(automations, eq(automations.id, automationRuns.automationId))
      .where(and(eq(automationRuns.customerId, customerId), eq(automations.channelId, channelId)))
      .orderBy(desc(automationSends.sentAt))
      .limit(limit),
    db
      .select({ productId: products.publicId, viewedAt: customerProductViews.viewedAt })
      .from(customerProductViews)
      .innerJoin(products, eq(products.id, customerProductViews.productId))
      .where(
        and(
          eq(customerProductViews.customerId, customerId),
          eq(customerProductViews.channelId, channelId),
        ),
      ),
  ])
  return { messages, viewedProducts }
}
