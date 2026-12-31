// Notification type registry (15-bildirimler §2): every type is declared in code with a zod data
// schema and built-in `en`/`tr` templates. A stored `notification_templates` row overrides a type;
// the built-in default is the fallback, and `en` is the last resort for an unsupported language.

import type { ZodTypeAny } from "zod"
import { type Locale, localeOf } from "../../../lib/locale"
import { adminEmailChangedType } from "./admin_email_changed"
import { adminInviteType } from "./admin_invite"
import { adminPasswordResetType } from "./admin_password_reset"
import { alertAdminType } from "./alert_admin"
import { appMessageType } from "./app_message"
import { backInStockType } from "./back_in_stock"
import { bankTransferType } from "./bank_transfer"
import { blogCommentAdminType } from "./blog_comment_admin"
import { cartReminderType } from "./cart_reminder"
import { companyApprovalDecidedType, companyApprovalRequestedType } from "./company_approval"
import { companyApprovedType } from "./company_approved"
import { companyRejectedType } from "./company_rejected"
import { draftOrderType } from "./draft_order"
import { emailConfirmType } from "./email_confirm"
import { exportReadyType } from "./export_ready"
import { giftCardType } from "./gift_card"
import { lowStockAdminType } from "./low_stock_admin"
import { newOrderAdminType } from "./new_order_admin"
import { offerCodeType } from "./offer_code"
import { orderCancelledType } from "./order_cancelled"
import { orderCancelledAdminType } from "./order_cancelled_admin"
import { orderDeliveredType } from "./order_delivered"
import { orderLinkType } from "./order_link"
import { orderPlacedType } from "./order_placed"
import { orderReadyType } from "./order_ready"
import { orderShippedType } from "./order_shipped"
import { passwordResetType } from "./password_reset"
import { paymentDueType } from "./payment_due"
import { paymentPendingType } from "./payment_pending"
import { refundFailedAdminType } from "./refund_failed_admin"
import { refundSettledType } from "./refund_settled"
import { returnApprovedType } from "./return_approved"
import { returnRejectedType } from "./return_rejected"
import { returnRequestedAdminType } from "./return_requested_admin"
import { reviewPendingAdminType } from "./review_pending_admin"
import { storeAppFailingAdminType } from "./store_app_failing_admin"
import { transferWaitingAdminType } from "./transfer_waiting_admin"
import { verificationEmailType } from "./verification_email"
import { warehouseOrderCancelledType, warehouseOrderType } from "./warehouse_order"

export type NotificationLang = Locale

/** Only `email` has a provider port today; SMS is declared in the schema but not delivered. */
export type NotificationChannel = "email"

export type NotificationTemplateSet = {
  subject: string
  html: string
  text: string
}

export type NotificationTypeDefinition = {
  code: string
  channels: readonly NotificationChannel[]
  dataSchema: ZodTypeAny
  defaultTemplates: Record<NotificationLang, NotificationTemplateSet>
  /** Valid data for this type; admin previews/test sends and the default templates render with it. */
  sample: unknown
  /** Marketing mail: sent only with a signed unsubscribe footer and `List-Unsubscribe` headers. */
  marketing?: true
}

export const NOTIFICATION_TYPES = {
  order_placed: orderPlacedType,
  order_cancelled: orderCancelledType,
  order_shipped: orderShippedType,
  order_ready: orderReadyType,
  order_delivered: orderDeliveredType,
  order_link: orderLinkType,
  return_approved: returnApprovedType,
  return_rejected: returnRejectedType,
  payment_pending: paymentPendingType,
  payment_due: paymentDueType,
  gift_card: giftCardType,
  offer_code: offerCodeType,
  bank_transfer: bankTransferType,
  new_order_admin: newOrderAdminType,
  order_cancelled_admin: orderCancelledAdminType,
  return_requested_admin: returnRequestedAdminType,
  transfer_waiting_admin: transferWaitingAdminType,
  warehouse_order: warehouseOrderType,
  warehouse_order_cancelled: warehouseOrderCancelledType,
  password_reset: passwordResetType,
  verification_email: verificationEmailType,
  email_confirm: emailConfirmType,
  refund_settled: refundSettledType,
  refund_failed_admin: refundFailedAdminType,
  store_app_failing_admin: storeAppFailingAdminType,
  export_ready: exportReadyType,
  admin_invite: adminInviteType,
  admin_password_reset: adminPasswordResetType,
  admin_email_changed: adminEmailChangedType,
  review_pending_admin: reviewPendingAdminType,
  low_stock_admin: lowStockAdminType,
  blog_comment_admin: blogCommentAdminType,
  cart_reminder: cartReminderType,
  draft_order: draftOrderType,
  back_in_stock: backInStockType,
  alert_admin: alertAdminType,
  company_approved: companyApprovedType,
  company_rejected: companyRejectedType,
  company_approval_requested: companyApprovalRequestedType,
  company_approval_decided: companyApprovalDecidedType,
  app_message: appMessageType,
} as const satisfies Record<string, NotificationTypeDefinition>

export type NotificationTypeCode = keyof typeof NOTIFICATION_TYPES

export function notificationType(code: string): NotificationTypeDefinition | undefined {
  return Object.hasOwn(NOTIFICATION_TYPES, code)
    ? NOTIFICATION_TYPES[code as NotificationTypeCode]
    : undefined
}

/** Language of our texts for a stored one. */
export const toNotificationLang: (value: unknown) => NotificationLang = localeOf

export function defaultTemplates(
  type: NotificationTypeDefinition,
  lang: NotificationLang,
): NotificationTemplateSet {
  return type.defaultTemplates[lang] ?? type.defaultTemplates.en
}
