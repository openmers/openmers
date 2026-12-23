import { contract, RpcError } from "@openmers/contract"
import {
  loadMailService,
  mailServiceKeys,
  type Platform,
  ServiceError,
  stopMailService,
  tryMailService,
  useMailService,
} from "@openmers/core"
import { Hono } from "hono"
import { MAIL_EVENTS_PATH } from "../../hooks/email"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAppsWrite } from "../apps/globalWrite"
import { auditActorOf } from "../auditActor"

const tryOut = fromContract(contract.admin.notifications.service.try)
const use = fromContract(contract.admin.notifications.service.use)
const events = fromContract(contract.admin.notifications.service.events)
const stop = fromContract(contract.admin.notifications.service.stop)

/** One service sends the mail of every channel. */
function writeCtx(rpc: ApiContext) {
  assertGlobalAppsWrite(rpc)
  return { platform: rpc.platform, now: rpc.now, actor: auditActorOf(rpc.ctx.actor) }
}

/** A key the shop's mail is sent with cannot be deleted by the way. */
export async function assertKeySendsNoMail(platform: Pick<Platform, "db">, name: string) {
  const { active } = await loadMailService(platform.db)
  if (active && mailServiceKeys(active).includes(name)) {
    throw new ServiceError(
      "INVALID_INPUT",
      `${name} sends the shop's e-mail; stop that in Settings, Notifications first`,
    )
  }
}

/** `/rpc/admin/notifications/service/*`: the outside service that sends the shop's e-mail. */
export const mailServiceRoutes = new Hono<RpcEnv>()
  .post("/try", tryOut.guard, tryOut.input, async (c) => {
    const rpc = c.var.rpc
    const ctx = writeCtx(rpc)
    const recipient = rpc.admin?.email
    if (!recipient) throw new RpcError("FORBIDDEN")
    const { status, error } = await tryMailService(ctx, {
      channelId: rpc.ctx.channel.id,
      recipient,
      service: c.req.valid("json"),
    })
    return c.json({ status: status === "sent" ? status : ("failed" as const), error }, 200)
  })
  .post("/use", use.guard, use.input, async (c) => {
    await useMailService(writeCtx(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/events", events.guard, events.input, async (c) => {
    const rpc = c.var.rpc
    assertGlobalAppsWrite(rpc)
    if (!rpc.mailEventsKey) throw new RpcError("NOT_FOUND", { message: "not in a background run" })
    const origin = rpc.publicUrl ?? new URL(c.req.url).origin
    return c.json(
      { url: new URL(`${MAIL_EVENTS_PATH}${await rpc.mailEventsKey.value()}`, origin).href },
      200,
    )
  })
  .post("/stop", stop.guard, stop.input, async (c) => {
    await stopMailService(writeCtx(c.var.rpc))
    return c.json({ ok: true as const }, 200)
  })
