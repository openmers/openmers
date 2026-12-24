import type { AppLocale } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

/** Notification types and languages the admin screen edits; the API fixes the same codes. */
export type NotificationType =
  | "order_placed"
  | "order_cancelled"
  | "order_shipped"
  | "order_ready"
  | "order_delivered"
  | "order_link"
  | "return_approved"
  | "return_rejected"
  | "payment_pending"
  | "payment_due"
  | "bank_transfer"
  | "new_order_admin"
  | "order_cancelled_admin"
  | "return_requested_admin"
  | "transfer_waiting_admin"
  | "password_reset"
  | "verification_email"
  | "email_confirm"
  | "refund_settled"
  | "refund_failed_admin"
  | "store_app_failing_admin"
  | "export_ready"
  | "admin_invite"
  | "admin_password_reset"
  | "admin_email_changed"
  | "review_pending_admin"
  | "low_stock_admin"
  | "blog_comment_admin"
  | "cart_reminder"
  | "draft_order"
  | "gift_card"
  | "back_in_stock"
  | "alert_admin"
  | "company_approved"
  | "company_rejected"
  | "app_message"

export type NotificationLang = AppLocale

export const NOTIFICATION_TYPE_ORDER: readonly NotificationType[] = [
  "order_placed",
  "order_cancelled",
  "order_shipped",
  "order_ready",
  "order_delivered",
  "order_link",
  "return_approved",
  "return_rejected",
  "payment_pending",
  "payment_due",
  "bank_transfer",
  "new_order_admin",
  "order_cancelled_admin",
  "return_requested_admin",
  "transfer_waiting_admin",
  "password_reset",
  "verification_email",
  "email_confirm",
  "refund_settled",
  "refund_failed_admin",
  "store_app_failing_admin",
  "export_ready",
  "admin_invite",
  "admin_password_reset",
  "admin_email_changed",
  "review_pending_admin",
  "low_stock_admin",
  "blog_comment_admin",
  "cart_reminder",
  "draft_order",
  "gift_card",
  "back_in_stock",
  "alert_admin",
  "company_approved",
  "company_rejected",
  "app_message",
]

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  order_placed: m.order_placed(),
  order_cancelled: m.order_cancelled(),
  order_shipped: m.order_shipped(),
  order_ready: m.order_ready_for_pickup(),
  order_delivered: m.order_delivered(),
  order_link: m.link_to_the_order_asked_for_by_the(),
  return_approved: m.return_approved(),
  return_rejected: m.return_rejected(),
  payment_pending: m.order_placed_payment_due(),
  payment_due: m.reminder_to_pay_orders_on_terms(),
  bank_transfer: m.bank_transfer_details(),
  new_order_admin: m.new_order_admin(),
  order_cancelled_admin: m.order_cancelled_by_customer_admin(),
  return_requested_admin: m.return_requested_admin(),
  transfer_waiting_admin: m.bank_transfer_expected_admin(),
  password_reset: m.password_reset(),
  verification_email: m.e_mail_verification(),
  email_confirm: m.confirm_stock_notice_or_marketing_e_mail(),
  refund_settled: m.refund_settled(),
  refund_failed_admin: m.refund_failed_admin(),
  store_app_failing_admin: m.own_app_keeps_failing_admin(),
  export_ready: m.export_ready_admin(),
  admin_invite: m.admin_invite(),
  admin_password_reset: m.admin_password_reset(),
  admin_email_changed: m.admin_e_mail_changed(),
  review_pending_admin: m.review_pending_admin(),
  low_stock_admin: m.low_stock_admin(),
  blog_comment_admin: m.blog_comment_to_review_admin(),
  cart_reminder: m.abandoned_cart_reminder(),
  draft_order: m.prepared_order_with_payment_link(),
  gift_card: m.gift_card_from_the_shop(),
  back_in_stock: m.back_in_stock(),
  alert_admin: m.system_alert_admin(),
  company_approved: m.company_approved(),
  company_rejected: m.company_rejected(),
  app_message: m.messages_of_your_own_apps(),
}

/** Password resets, order links, admin invites and export links have no other delivery route. */
export function isTypeLocked(type: NotificationType): boolean {
  return (
    type === "password_reset" ||
    type === "verification_email" ||
    type === "email_confirm" ||
    type === "order_link" ||
    type === "export_ready" ||
    type === "admin_invite" ||
    type === "admin_password_reset" ||
    type === "admin_email_changed"
  )
}

export type TemplateDraft = { subject: string; html: string }
