import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// The outside service that sends the shop's e-mail: tried first with a mail to the signed-in admin, then used.

const okSchema = z.object({ ok: z.literal(true) })

export const mailServiceSummarySchema = z.object({
  name: z.string(),
  /** The address mail comes from. */
  from: z.string(),
  host: z.string(),
})

export const adminMailService = {
  try: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "external",
        summary:
          'Set up the one POST request with which an outside service sends an e-mail, and send a test with it to the signed-in admin only. Write {{KEY_NAME}} for a saved key; {{to}} {{subject}} {{html}} {{text}} {{from}} (or {{fromEmail}} {{fromName}}) {{replyTo}} {{id}} for the message, {{id}} also as the service\'s idempotency header, and "{{headers}}" as the whole value where it takes extra mail headers. Nothing else changes yet.',
      }),
    )
    .input(
      z.object({
        name: z.string().trim().min(1).max(60),
        from: z.email().max(254),
        url: z.string().min(1).max(2000),
        headers: z.record(z.string().max(100), z.string().max(4000)).default({}),
        /** An object is sent as JSON, a text as it is. */
        body: z.unknown(),
      }),
    )
    .output(z.object({ status: z.enum(["sent", "failed"]), error: z.string().optional() })),
  use: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Send all e-mail of the shop through the service that was tried, once the admin says the test e-mail arrived.",
      }),
    )
    .input(mailServiceSummarySchema)
    .output(okSchema),
  events: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "The shop's own secret address for the mail service's webhook: bounced addresses get no more e-mail, spam complaints no more marketing. The service must send its bounce and complaint events there as JSON.",
      }),
    )
    .input(z.object({}))
    .output(z.object({ url: z.string() })),
  stop: adminProcedure("apps:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Stop sending e-mail through the outside service; the server's own sender takes over if there is one.",
      }),
    )
    .input(z.object({}))
    .output(okSchema),
}
