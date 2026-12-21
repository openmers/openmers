import { stripeArgs } from "./args"
import { stripePaymentHandler } from "./handler"

export type { StripeArgs } from "./args"
export { stripeArgs } from "./args"
export { createStripePaymentHandler, stripePaymentHandler } from "./handler"

/** Registration shape used by the core registry (`{ handler, args }`). */
export const stripeHandlerDefinition: {
  handler: typeof stripePaymentHandler
  args: typeof stripeArgs
} = { handler: stripePaymentHandler, args: stripeArgs }
