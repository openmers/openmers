import type { DeliveryOptions } from "@openmers/core"
import type { ApiContext } from "../../rpc/base"
import { smsSource } from "../storeApps/sms"

/** How marketing mail leaves this server: sender, unsubscribe links and the shop address. */
export const deliveryOf = (rpc: ApiContext): DeliveryOptions => ({
  email: rpc.notify?.email,
  from: rpc.notify?.from,
  unsubscribe: rpc.unsubscribeSigner,
  // a module of the server sends no advertising
  sms: smsSource(rpc.commerce, undefined),
  urls: { publicUrl: rpc.publicUrl, storefrontUrl: rpc.storefrontUrl },
})
