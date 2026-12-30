import {
  catalogIndexHandlers,
  composeJobHandlers,
  createAutomationHandlers,
  createCampaignHandlers,
  createDeliverWebhook,
  createEmailConfirmSigner,
  createNotifyHandlers,
  createReportHandlers,
  createReturnRefundHandler,
  createTelegramHandlers,
  createUnsubscribeSigner,
  defineHandlers,
  type JobHandlers,
  telegramOrderChat,
  unconsumedEventHandlers,
} from "@openmers/core"
import { agentEventHandlers } from "../admin/agents/triggers"
import { storeAppHandlers } from "../admin/storeApps/jobs"
import { type CommerceConfigSource, createCommerceConfig } from "../commerce/config"
import type { AgentRuntime } from "../features/agent/runtime"
import { purgeJobHandlers } from "../platform/cloudflare/purgeLater"
import { createDohResolver } from "./doh"
import type { WorkerConfig } from "./env"

type DeliveryOptions = Parameters<typeof createNotifyHandlers>[0]

/** Every job topic of the Worker, as `server.ts` composes them for Node. */
export function workerJobHandlers(
  runtime: AgentRuntime | undefined,
  commerce: CommerceConfigSource,
  config: WorkerConfig,
  notify: DeliveryOptions,
): JobHandlers {
  const delivery = {
    ...notify,
    unsubscribe: createUnsubscribeSigner(config.OPENMERS_AUTH_SECRET),
    confirm: createEmailConfirmSigner(config.OPENMERS_AUTH_SECRET),
    urls: {
      publicUrl: config.OPENMERS_PUBLIC_URL,
      storefrontUrl: config.OPENMERS_STOREFRONT_URL,
    },
  }
  return composeJobHandlers(
    agentEventHandlers(runtime, commerce),
    storeAppHandlers(commerce),
    catalogIndexHandlers,
    createNotifyHandlers({ ...delivery, orderChat: telegramOrderChat }),
    createTelegramHandlers(delivery),
    createCampaignHandlers(delivery),
    createAutomationHandlers(delivery),
    createReportHandlers(),
    unconsumedEventHandlers,
    purgeJobHandlers,
    defineHandlers({
      "return.refund_requested": createReturnRefundHandler(
        async ({ platform, now }) => (await createCommerceConfig({ platform }).get(now)).payments,
      ),
      // No `allowPrivate` on the Worker: the delivery guard always checks resolved addresses.
      webhook: createDeliverWebhook({ resolve: createDohResolver() }),
    }),
  )
}
