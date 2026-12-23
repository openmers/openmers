import { applyBounce, applyComplaint, type Platform, readMailEvents } from "@openmers/core"
import type { Context } from "hono"
import type { AppEnv } from "../http/env"
import { apiError } from "../http/errors"

/** Path of the address a mail service reports to; the secret key follows. */
export const MAIL_EVENTS_PATH = "/hooks/email/"

/**
 * `POST /hooks/email/<key>`: the mail service says an address does not exist (no more mail to it)
 * or that a mail was called spam (no more marketing). Services sign differently or not at all, so
 * the secret address is the proof. Repeats change nothing.
 */
export async function mailEventsHook(c: Context<AppEnv>) {
  const { platform, now, requestId, mailEventsKey } = c.get("apiContext")
  if (!(await mailEventsKey?.matches(c.req.param("key") ?? "")))
    return apiError(c, 404, "NOT_FOUND")
  const ctx = { platform, now, requestId }
  for (const event of readMailEvents(await c.req.json().catch(() => null))) {
    if (event.kind === "bounce") await applyBounce(ctx, event.email, event.reason)
    else await applyComplaint(ctx, event.email, event.reason)
  }
  return c.json({ ok: true }, 200)
}
