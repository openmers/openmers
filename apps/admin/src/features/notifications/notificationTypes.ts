import { m } from "../../paraglide/messages.js"

/** Notification types the admin screen edits; the API fixes the same codes. */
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
  | "warehouse_order"
  | "warehouse_order_cancelled"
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
  | "offer_code"
  | "back_in_stock"
  | "alert_admin"
  | "company_approved"
  | "company_rejected"
  | "company_approval_requested"
  | "company_approval_decided"
  | "app_message"

/** Whom a mail is for; each has a page of its own. */
export type Audience = "customer" | "staff"

/** The mails as the pages list them, in groups. */
export const NOTIFICATION_GROUPS: Record<
  Audience,
  readonly { title: string; types: readonly NotificationType[] }[]
> = {
  customer: [
    {
      title: m.orders(),
      types: ["order_placed", "payment_pending", "draft_order", "order_shipped", "order_delivered"],
    },
    { title: m.pickup(), types: ["order_ready"] },
    { title: m.payments(), types: ["bank_transfer", "payment_due", "refund_settled", "gift_card"] },
    {
      title: m.notify_changes_and_returns(),
      types: ["order_cancelled", "order_link", "return_approved", "return_rejected"],
    },
    { title: m.notify_account(), types: ["verification_email", "password_reset"] },
    {
      title: m.companies(),
      types: [
        "company_approved",
        "company_rejected",
        "company_approval_requested",
        "company_approval_decided",
      ],
    },
    {
      title: m.notify_marketing(),
      types: ["cart_reminder", "back_in_stock", "email_confirm", "offer_code"],
    },
    { title: m.apps(), types: ["app_message"] },
  ],
  staff: [
    {
      title: m.orders(),
      types: [
        "new_order_admin",
        "transfer_waiting_admin",
        "order_cancelled_admin",
        "return_requested_admin",
        "refund_failed_admin",
      ],
    },
    { title: m.notify_warehouse(), types: ["warehouse_order", "warehouse_order_cancelled"] },
    { title: m.store(), types: ["low_stock_admin", "review_pending_admin", "blog_comment_admin"] },
    {
      title: m.notify_team(),
      types: ["admin_invite", "admin_password_reset", "admin_email_changed"],
    },
    { title: m.system(), types: ["export_ready", "store_app_failing_admin", "alert_admin"] },
  ],
}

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
  new_order_admin: m.staff_mail_new_order(),
  order_cancelled_admin: m.staff_mail_order_cancelled(),
  return_requested_admin: m.staff_mail_return_requested(),
  transfer_waiting_admin: m.staff_mail_transfer_waiting(),
  warehouse_order: m.staff_mail_warehouse_order(),
  warehouse_order_cancelled: m.staff_mail_warehouse_cancelled(),
  password_reset: m.password_reset(),
  verification_email: m.e_mail_verification(),
  email_confirm: m.confirm_stock_notice_or_marketing_e_mail(),
  refund_settled: m.refund_settled(),
  refund_failed_admin: m.staff_mail_refund_failed(),
  store_app_failing_admin: m.staff_mail_store_app_failing(),
  export_ready: m.staff_mail_export_ready(),
  admin_invite: m.admin_invite(),
  admin_password_reset: m.admin_password_reset(),
  admin_email_changed: m.admin_e_mail_changed(),
  review_pending_admin: m.staff_mail_review_pending(),
  low_stock_admin: m.staff_mail_low_stock(),
  blog_comment_admin: m.staff_mail_blog_comment(),
  cart_reminder: m.abandoned_cart_reminder(),
  draft_order: m.prepared_order_with_payment_link(),
  gift_card: m.gift_card_from_the_shop(),
  offer_code: m.code_from_a_popup(),
  back_in_stock: m.back_in_stock(),
  alert_admin: m.staff_mail_alert(),
  company_approved: m.company_approved(),
  company_rejected: m.company_rejected(),
  company_approval_requested: m.order_waits_for_approval(),
  company_approval_decided: m.answer_to_an_order_that_waited(),
  app_message: m.messages_of_your_own_apps(),
}

/** When each mail goes out. */
export const NOTIFICATION_HINTS: Record<NotificationType, string> = {
  order_placed: m.when_order_placed(),
  payment_pending: m.when_payment_pending(),
  draft_order: m.when_draft_order(),
  order_shipped: m.when_order_shipped(),
  order_delivered: m.when_order_delivered(),
  order_ready: m.when_order_ready(),
  bank_transfer: m.when_bank_transfer(),
  payment_due: m.when_payment_due(),
  refund_settled: m.when_refund_settled(),
  gift_card: m.when_gift_card(),
  offer_code: m.when_code_from_a_popup(),
  order_cancelled: m.when_order_cancelled(),
  order_link: m.when_order_link(),
  return_approved: m.when_return_approved(),
  return_rejected: m.when_return_rejected(),
  verification_email: m.when_verification_email(),
  password_reset: m.when_password_reset(),
  company_approved: m.when_company_approved(),
  company_rejected: m.when_company_rejected(),
  company_approval_requested: m.when_company_approval_requested(),
  company_approval_decided: m.when_company_approval_decided(),
  cart_reminder: m.when_cart_reminder(),
  back_in_stock: m.when_back_in_stock(),
  email_confirm: m.when_email_confirm(),
  app_message: m.when_app_message(),
  new_order_admin: m.when_new_order_admin(),
  transfer_waiting_admin: m.when_transfer_waiting_admin(),
  warehouse_order: m.when_warehouse_order(),
  warehouse_order_cancelled: m.when_warehouse_cancelled(),
  order_cancelled_admin: m.when_order_cancelled_admin(),
  return_requested_admin: m.when_return_requested_admin(),
  refund_failed_admin: m.when_refund_failed_admin(),
  low_stock_admin: m.when_low_stock_admin(),
  review_pending_admin: m.when_review_pending_admin(),
  blog_comment_admin: m.when_blog_comment_admin(),
  admin_invite: m.when_admin_invite(),
  admin_password_reset: m.when_admin_password_reset(),
  admin_email_changed: m.when_admin_email_changed(),
  export_ready: m.when_export_ready(),
  store_app_failing_admin: m.when_store_app_failing_admin(),
  alert_admin: m.when_alert_admin(),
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
