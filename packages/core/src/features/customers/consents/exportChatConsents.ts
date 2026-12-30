import type { Db } from "../../../platform"
import { exportTelegramConsents, exportTelegramOrderChats } from "./telegram"
import { exportWhatsappConsents } from "./whatsapp"

/** What a customer said about messages on WhatsApp and Telegram, and where order messages go, newest first. */
export async function exportChatConsents(db: Db, customerId: number, limit: number) {
  const [whatsapp, telegram, orders] = await Promise.all([
    exportWhatsappConsents(db, customerId, limit),
    exportTelegramConsents(db, customerId, limit),
    exportTelegramOrderChats(db, customerId, limit),
  ])
  return { whatsapp, telegram, orders }
}
