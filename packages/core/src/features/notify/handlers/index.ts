// One factory for both entry points (Node server and Worker) so the topic map cannot drift.

import { defineHandlers } from "../../../jobs/registry"
import type { JobHandler, JobHandlers } from "../../../jobs/types"
import {
  ADMIN_INVITE_EMAIL_EVENT,
  ADMIN_PASSWORD_RESET_EMAIL_EVENT,
  PASSWORD_RESET_EMAIL_EVENT,
  VERIFICATION_EMAIL_EVENT,
} from "../../auth"
import { ensureAgreement } from "../../documents"
import { EMAIL_CONFIRM_EVENT } from "../../emailConfirm"
import { PAYMENT_DUE_EVENT } from "../../orders/due/remindDuePayments"
import { type OrderChat, orderOfMail } from "../orderChat"
import { deliverSms, type SmsOptions } from "../sms/deliverSms"
import { withOrderSms } from "../sms/orderSms"
import { createBackInStockHandler } from "./backInStock"
import { createBlogCommentAdminHandler } from "./blogCommentAdmin"
import { createCartReminderHandler } from "./cartReminder"
import { createApprovalDecidedHandler, createApprovalRequestedHandler } from "./companyApproval"
import { companyApprovedHandler, companyRejectedHandler } from "./companyDecision"
import { createDeliveryHandler, type DeliveryOptions } from "./delivery"
import { createEmailConfirmHandler } from "./emailConfirm"
import type { SiteUrls } from "./links"
import { createLowStockAdminHandler } from "./lowStockAdmin"
import { createNewOrderAdminHandler } from "./newOrderAdmin"
import { createOrderCancelledFanout } from "./orderCancelledAdmin"
import { orderDeliveredHandler } from "./orderDelivered"
import { NOTIFY_SEND_TOPIC, orderPlacedHandler } from "./orderPlaced"
import { orderShippedHandler } from "./orderShipped"
import { paymentDueHandler } from "./paymentDue"
import { createRefundFailedAdminHandler } from "./refundFailedAdmin"
import { refundSettledHandler } from "./refundSettled"
import { returnApprovedHandler } from "./returnApproved"
import { returnRejectedHandler } from "./returnRejected"
import { createReturnRequestedAdminHandler } from "./returnRequestedAdmin"
import { createReviewPendingAdminHandler } from "./reviewPendingAdmin"
import { createStoreAppFailingAdminHandler } from "./storeAppFailingAdmin"
import { createTransferWaitingAdminHandler, TRANSFER_WAITING_EVENT } from "./transferWaitingAdmin"
import { warehouseOrderHandler } from "./warehouseOrder"

/** Customer e-mail first, then the owners and the warehouses; all are idempotent on their deterministic ids. */
const createOrderPlacedFanout = (urls: SiteUrls): JobHandler => {
  const notifyAdmins = createNewOrderAdminHandler(urls)
  return async (job, ctx) => {
    // first, so the text is kept even when nobody can be written to
    if (typeof job.payload.order === "string") await ensureAgreement(ctx, job.payload.order)
    await orderPlacedHandler(job, ctx)
    await notifyAdmins(job, ctx)
    await warehouseOrderHandler("warehouse_order")(job, ctx)
  }
}

/**
 * `order.placed`, `order.cancelled`, `fulfillment.shipped`, `fulfillment.delivered`,
 * `return.requested`, `return.approved`, `return.rejected`, `refund.settled`, `refund.failed`, `cart.reminder` and `back_in_stock.available` fan out to delivery rows; `notify.send`,
 * `customer.password_reset`, `customer.verification_email` and `admin.invite`/`admin.password_reset` all go through the same
 * delivery handler. With no provider configured a notify row is logged `skipped_no_provider` and
 * succeeds (15-bildirimler §6).
 */
export function createNotifyHandlers(
  options: DeliveryOptions & SmsOptions & { orderChat?: OrderChat } = {},
): JobHandlers {
  const urls = options.urls ?? {}
  const deliver = createDeliveryHandler(options)
  // Without a provider no SMS row is written at all: most shops never set one up.
  const sms: typeof withOrderSms = (type, handler) =>
    options.sms ? withOrderSms(type, handler) : handler
  return defineHandlers({
    "order.placed": sms("order_placed", createOrderPlacedFanout(urls)),
    "order.cancelled": async (job, ctx) => {
      await createOrderCancelledFanout(urls)(job, ctx)
      await warehouseOrderHandler("warehouse_order_cancelled")(job, ctx)
    },
    "fulfillment.shipped": sms("order_shipped", orderShippedHandler),
    "fulfillment.delivered": sms("order_delivered", orderDeliveredHandler),
    [TRANSFER_WAITING_EVENT]: createTransferWaitingAdminHandler(urls),
    "return.requested": createReturnRequestedAdminHandler(urls),
    "return.approved": returnApprovedHandler,
    "return.shipment_updated": returnApprovedHandler,
    "return.rejected": returnRejectedHandler,
    "refund.settled": refundSettledHandler,
    [PAYMENT_DUE_EVENT]: paymentDueHandler,
    "refund.failed": createRefundFailedAdminHandler(urls),
    "storeApp.failing": createStoreAppFailingAdminHandler(urls),
    "review.pending": createReviewPendingAdminHandler(urls),
    "stock.low": createLowStockAdminHandler(urls),
    "blog.comment.pending": createBlogCommentAdminHandler(urls),
    "cart.reminder": createCartReminderHandler(urls),
    "back_in_stock.available": createBackInStockHandler(urls),
    [EMAIL_CONFIRM_EVENT]: createEmailConfirmHandler(urls, options.confirm),
    "company.approved": companyApprovedHandler,
    "company.rejected": companyRejectedHandler,
    "company.approval_requested": createApprovalRequestedHandler(urls),
    "company.approval_decided": createApprovalDecidedHandler(urls),
    [NOTIFY_SEND_TOPIC]: async (job, ctx) => {
      if (job.payload.channel === "sms") return deliverSms(options)(job, ctx)
      // First, so a mail service that is down does not hold it up; a retry adds nothing.
      if (orderOfMail(job.payload)) await options.orderChat?.(job, ctx)
      return deliver(job, ctx)
    },
    [PASSWORD_RESET_EMAIL_EVENT]: deliver,
    [VERIFICATION_EMAIL_EVENT]: deliver,
    [ADMIN_INVITE_EMAIL_EVENT]: deliver,
    [ADMIN_PASSWORD_RESET_EMAIL_EVENT]: deliver,
  })
}
