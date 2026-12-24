// Mails the bank details of a reserved checkout. Called by the checkout itself: no order exists yet, so
// there is no `order.placed` to react to, and the page showing the details is easily closed.
import { channels, customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { enqueueStatement } from "../../outbox"
import { buildBankTransferData, toNotificationLang } from "../types"
import { buildNotifyStatements, customerName } from "./shared"
import { TRANSFER_WAITING_EVENT } from "./transferWaitingAdmin"

export type BankTransferMailInput = {
  reservationPublicId: string
  channelId: number
  customerId: number
  lang: string
  instructions: unknown
}

/** One mail per reservation, and an event that tells the merchant; does nothing for a payment method that is not a bank transfer. */
export async function sendBankTransferDetails(
  ctx: { platform: Pick<Platform, "db" | "atomic">; now: number },
  input: BankTransferMailInput,
): Promise<void> {
  const p = ctx.platform
  const [customer] = await p.db
    .select({
      email: customers.email,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(customers)
    .where(eq(customers.id, input.customerId))
    .limit(1)
  const [channel] = await p.db
    .select({ timezone: channels.timezone })
    .from(channels)
    .where(eq(channels.id, input.channelId))
    .limit(1)
  if (!customer?.email || !channel) return
  const lang = toNotificationLang(input.lang)
  const data = buildBankTransferData(
    {
      customerName: customerName(customer),
      timezone: channel.timezone,
      instructions: input.instructions,
    },
    lang,
  )
  if (!data) return
  const { reservationPublicId: reservation, channelId, customerId, instructions } = input
  await p.atomic([
    enqueueStatement(
      p.db,
      {
        kind: "event",
        event: TRANSFER_WAITING_EVENT,
        payload: { reservation, channelId, customerId, instructions },
        dedupeKey: `${TRANSFER_WAITING_EVENT}:${reservation}`,
      },
      ctx.now,
    ),
    ...(await buildNotifyStatements(p, {
      now: ctx.now,
      sourcePublicId: input.reservationPublicId,
      type: "bank_transfer",
      salesChannelId: input.channelId,
      lang: input.lang,
      recipient: customer.email,
      data,
    })),
  ])
}
