// One factory for both entry points (Node server and Worker) so the topic map cannot drift.

import { defineHandlers } from "../../../jobs/registry"
import type { JobHandler, JobHandlers } from "../../../jobs/types"
import {
  ADMIN_INVITE_EMAIL_EVENT,
  ADMIN_PASSWORD_RESET_EMAIL_EVENT,
  PASSWORD_RESET_EMAIL_EVENT,
  VERIFICATION_EMAIL_EVENT,
} from "../../auth"
import { createBackInStockHandler } from "./backInStock"
import { createBlogCommentAdminHandler } from "./blogCommentAdmin"
import { createCartReminderHandler } from "./cartReminder"
import { companyApprovedHandler, companyRejectedHandler } from "./companyDecision"
import { createDeliveryHandler, type DeliveryOptions } from "./delivery"
import type { SiteUrls } from "./links"
import { createLowStockAdminHandler } from "./lowStockAdmin"
import { createNewOrderAdminHandler } from "./newOrderAdmin"
import { createOrderCancelledFanout } from "./orderCancelledAdmin"
import { orderDeliveredHandler } from "./orderDelivered"
import { NOTIFY_SEND_TOPIC, orderPlacedHandler } from "./orderPlaced"
import { orderShippedHandler } from "./orderShipped"
import { createRefundFailedAdminHandler } from "./refundFailedAdmin"
import { refundSettledHandler } from "./refundSettled"
import { returnApprovedHandler } from "./returnApproved"
import { returnRejectedHandler } from "./returnRejected"
import { createReturnRequestedAdminHandler } from "./returnRequestedAdmin"
import { createReviewPendingAdminHandler } from "./reviewPendingAdmin"
import { createTransferWaitingAdminHandler, TRANSFER_WAITING_EVENT } from "./transferWaitingAdmin"

/** Customer e-mail first, then the admin fan-out; both are idempotent on their deterministic ids. */
const createOrderPlacedFanout = (urls: SiteUrls): JobHandler => {
  const notifyAdmins = createNewOrderAdminHandler(urls)
  return async (job, ctx) => {
    await orderPlacedHandler(job, ctx)
    await notifyAdmins(job, ctx)
  }
}

/**
 * `order.placed`, `order.cancelled`, `fulfillment.shipped`, `fulfillment.delivered`,
 * `return.requested`, `return.approved`, `return.rejected`, `refund.settled`, `refund.failed`, `cart.reminder` and `back_in_stock.available` fan out to delivery rows; `notify.send`,
 * `customer.password_reset`, `customer.verification_email` and `admin.invite`/`admin.password_reset` all go through the same
 * delivery handler. With no provider configured a notify row is logged `skipped_no_provider` and
 * succeeds (15-bildirimler §6).
 */
export function createNotifyHandlers(options: DeliveryOptions = {}): JobHandlers {
  const urls = options.urls ?? {}
  const deliver = createDeliveryHandler(options)
  return defineHandlers({
    "order.placed": createOrderPlacedFanout(urls),
    "order.cancelled": createOrderCancelledFanout(urls),
    "fulfillment.shipped": orderShippedHandler,
    "fulfillment.delivered": orderDeliveredHandler,
    [TRANSFER_WAITING_EVENT]: createTransferWaitingAdminHandler(urls),
    "return.requested": createReturnRequestedAdminHandler(urls),
    "return.approved": returnApprovedHandler,
    "return.shipment_updated": returnApprovedHandler,
    "return.rejected": returnRejectedHandler,
    "refund.settled": refundSettledHandler,
    "refund.failed": createRefundFailedAdminHandler(urls),
    "review.pending": createReviewPendingAdminHandler(urls),
    "stock.low": createLowStockAdminHandler(urls),
    "blog.comment.pending": createBlogCommentAdminHandler(urls),
    "cart.reminder": createCartReminderHandler(urls),
    "back_in_stock.available": createBackInStockHandler(urls),
    "company.approved": companyApprovedHandler,
    "company.rejected": companyRejectedHandler,
    [NOTIFY_SEND_TOPIC]: deliver,
    [PASSWORD_RESET_EMAIL_EVENT]: deliver,
    [VERIFICATION_EMAIL_EVENT]: deliver,
    [ADMIN_INVITE_EMAIL_EVENT]: deliver,
    [ADMIN_PASSWORD_RESET_EMAIL_EVENT]: deliver,
  })
}
