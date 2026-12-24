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

export type NotificationLang = "en" | "tr"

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

export const NOTIFICATION_LANGS: readonly NotificationLang[] = ["en", "tr"]

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  order_placed: "Order placed",
  order_cancelled: "Order cancelled",
  order_shipped: "Order shipped",
  order_ready: "Order ready for pickup",
  order_delivered: "Order delivered",
  order_link: "Link to the order, asked for by the customer",
  return_approved: "Return approved",
  return_rejected: "Return rejected",
  payment_pending: "Order placed, payment due",
  payment_due: "Reminder to pay (orders on terms)",
  bank_transfer: "Bank transfer details",
  new_order_admin: "New order (admin)",
  order_cancelled_admin: "Order cancelled by customer (admin)",
  return_requested_admin: "Return requested (admin)",
  transfer_waiting_admin: "Bank transfer expected (admin)",
  password_reset: "Password reset",
  verification_email: "E-mail verification",
  email_confirm: "Confirm stock notice or marketing e-mail",
  refund_settled: "Refund settled",
  refund_failed_admin: "Refund failed (admin)",
  store_app_failing_admin: "Own app keeps failing (admin)",
  export_ready: "Export ready (admin)",
  admin_invite: "Admin invite",
  admin_password_reset: "Admin password reset",
  admin_email_changed: "Admin e-mail changed",
  review_pending_admin: "Review pending (admin)",
  low_stock_admin: "Low stock (admin)",
  blog_comment_admin: "Blog comment to review (admin)",
  cart_reminder: "Abandoned cart reminder",
  draft_order: "Prepared order with payment link",
  gift_card: "Gift card from the shop",
  back_in_stock: "Back in stock",
  alert_admin: "System alert (admin)",
  company_approved: "Company approved",
  company_rejected: "Company rejected",
  app_message: "Messages of your own apps",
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
