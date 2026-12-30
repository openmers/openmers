import { done, graph } from "./graph"
import type { WhatsappPlatform } from "./types"

export type WhatsappKeys = {
  phoneId: string
  accountId: string
  token: string
  appSecret: string
}

/** Asks Meta to report answers to this shop, whatever else the app and the account are used for. */
export async function listen(
  p: Pick<WhatsappPlatform, "outside">,
  keys: WhatsappKeys,
  appId: string,
  /** Where to report, and what Meta says when it asks whether the address is ours. */
  { url, word: verify_token }: { url: string; word: string },
) {
  await graph(p, `${appId}|${keys.appSecret}`, `${appId}/subscriptions`, done, {
    method: "POST",
    body: {
      object: "whatsapp_business_account",
      callback_url: url,
      fields: "messages",
      verify_token,
    },
  })
  await graph(p, keys.token, `${keys.accountId}/subscribed_apps`, done, { method: "POST" })
  // The number's own address goes before that of the app, which another shop may share.
  await graph(p, keys.token, keys.phoneId, done, {
    method: "POST",
    body: { webhook_configuration: { override_callback_uri: url, verify_token } },
  })
}
