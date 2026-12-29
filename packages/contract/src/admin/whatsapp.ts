import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// The WhatsApp number the current sales channel writes marketing messages from. It hangs on an OpenWA
// server the owner runs (https://github.com/rmyndharis/OpenWA), linked to the phone like WhatsApp Web.

export const whatsappStatusSchema = z.object({
  /** off: not connected; waiting: the server starts or the code has to be scanned; on: messages go out. */
  state: z.enum(["off", "waiting", "on", "error"]),
  /** Address of the server. */
  url: z.string().nullable(),
  phone: z.string().nullable(),
  /** The server tells the shop about answers, so whoever writes STOP gets nothing more. */
  hears: z.boolean(),
  /** What is wrong when the state is `error`. */
  problem: z.string().nullable(),
})

export const adminWhatsapp = {
  status: adminProcedure("settings:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Whether the shop is connected to WhatsApp and with which number. Connecting is done by the admin on the page /settings/whatsapp.",
      }),
    )
    .output(whatsappStatusSchema),
  /** What the phone scans to link itself; null while there is nothing to scan. */
  code: adminProcedure("settings:write").output(z.object({ image: z.string().nullable() })),
  connect: adminProcedure("settings:write")
    .input(
      z.object({
        url: z.string().trim().min(1).max(300),
        key: z.string().trim().min(1).max(500),
      }),
    )
    .output(whatsappStatusSchema),
  disconnect: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Sign the shop's number out of WhatsApp; campaigns and automations on WhatsApp stop going out.",
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
}
