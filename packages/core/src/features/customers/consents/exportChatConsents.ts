import type { Db } from "../../../platform"
import { exportTelegramConsents } from "./telegram"
import { exportWhatsappConsents } from "./whatsapp"

/** What a customer said about messages on WhatsApp and Telegram, newest first. */
export async function exportChatConsents(db: Db, customerId: number, limit: number) {
  const [whatsapp, telegram] = await Promise.all([
    exportWhatsappConsents(db, customerId, limit),
    exportTelegramConsents(db, customerId, limit),
  ])
  return { whatsapp, telegram }
}
