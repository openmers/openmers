// `refund_failed_admin` notification: the provider rejected a refund it had accepted, so the
// customer was told about money that never came. Same data as the customer's `refund_settled`.
import {
  type RefundSettledData,
  refundSettledDataSchema,
  refundSettledSample,
} from "./refund_settled"
import type { NotificationTypeDefinition } from "./registry"

const en = {
  subject: "Refund failed for order {{ number }}",
  html:
    "<p>The payment provider rejected the refund of <strong>{{ amount }}</strong> for order <strong>{{ number }}</strong>.</p>" +
    "<p>{{ customerName }} did not get this money. Refund it again from the order page or pay it back another way.</p>",
  text:
    "The payment provider rejected the refund of {{ amount }} for order {{ number }}.\n\n" +
    "{{ customerName }} did not get this money. Refund it again from the order page or pay it back another way.\n",
}

const tr = {
  subject: "{{ number }} numaralı siparişin iadesi gerçekleşmedi",
  html:
    "<p>Ödeme sağlayıcısı <strong>{{ number }}</strong> numaralı siparişin <strong>{{ amount }}</strong> tutarındaki iadesini reddetti.</p>" +
    "<p>Para müşteriye ulaşmadı ({{ customerName }}). Sipariş sayfasından yeniden iade edin ya da başka bir yoldan geri ödeyin.</p>",
  text:
    "Ödeme sağlayıcısı {{ number }} numaralı siparişin {{ amount }} tutarındaki iadesini reddetti.\n\n" +
    "Para müşteriye ulaşmadı ({{ customerName }}). Sipariş sayfasından yeniden iade edin ya da başka bir yoldan geri ödeyin.\n",
}

export const refundFailedAdminType = {
  code: "refund_failed_admin",
  channels: ["email"] as const,
  dataSchema: refundSettledDataSchema,
  defaultTemplates: { en, tr },
  sample: refundSettledSample satisfies RefundSettledData,
} satisfies NotificationTypeDefinition
