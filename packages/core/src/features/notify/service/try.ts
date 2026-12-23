import type { Platform } from "../../../platform"
import { sendTest, type TestSendResult } from "../admin/write"
import { namedSender, resolveChannel } from "../handlers/message"
import { keepTriedMailService, parseMailService } from "./config"
import { serviceEmailProvider } from "./sender"

type Ctx = { platform: Pick<Platform, "db" | "atomic" | "storage" | "secrets" | "outside"> } & Omit<
  Parameters<typeof keepTriedMailService>[0],
  "platform"
>

/** Sends a sample mail through a service, and keeps the service to choose from when it took the mail. */
export async function tryMailService(
  ctx: Ctx,
  input: { channelId: number; recipient: string; service: unknown },
): Promise<TestSendResult> {
  const { platform } = ctx
  const config = parseMailService(input.service)
  const channel = await resolveChannel(platform, input.channelId)
  const result = await sendTest(
    platform,
    { type: "order_placed", lang: channel?.lang ?? "en", channelId: input.channelId },
    {
      email: serviceEmailProvider(platform, config),
      from: namedSender(config.from, channel?.name ?? null),
      recipient: input.recipient,
    },
  )
  if (result.status === "sent") await keepTriedMailService(ctx, config)
  return result
}
