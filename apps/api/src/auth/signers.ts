import {
  createEmailConfirmSigner,
  createGiftCardCodes,
  createUnsubscribeSigner,
} from "@openmers/core"
import { createCartSigner } from "./cartToken"
import { createMailEventsKey } from "./mailEventsKey"

/** Everything a request derives from the auth secret; each one uses its own key. */
export const createSigners = (secret: string) => ({
  cartSigner: createCartSigner(secret),
  unsubscribeSigner: createUnsubscribeSigner(secret),
  confirmSigner: createEmailConfirmSigner(secret),
  giftCardCodes: createGiftCardCodes(secret),
  mailEventsKey: createMailEventsKey(secret),
})
