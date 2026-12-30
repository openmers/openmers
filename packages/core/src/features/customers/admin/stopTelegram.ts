import { telegramConsent, telegramConsentStatement } from "../consents/telegram"
import type { CustomerAdminCtx } from "../types"
import { type CustomerRef, editableCustomer } from "./contact"
import { edited } from "./editCustomer"

/**
 * Takes a customer off the shop's bot after they asked for it outside Telegram; `reason` stays in the
 * log as the proof. Only the customer can start it: a bot writes to nobody who did not.
 */
export async function stopCustomerTelegram(
  ctx: CustomerAdminCtx,
  input: CustomerRef & { reason: string },
): Promise<{ changed: boolean }> {
  const { platform: p, now } = ctx
  const row = await editableCustomer(p, input)
  const current = await telegramConsent(p, input.channelId, row.id)
  if (!current?.granted) return { changed: false }
  const { botId, chatId } = current
  const { reason } = input
  await p.atomic([
    telegramConsentStatement(
      p.db,
      { customerId: row.id, botId, chatId, granted: false, source: "admin", reason },
      now,
    ),
    edited(ctx, input, "customers:stop_telegram", { granted: false }),
  ])
  return { changed: true }
}
