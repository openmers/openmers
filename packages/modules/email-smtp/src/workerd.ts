import type { EmailModule } from "@openmers/core"

/**
 * What Workers get instead of the SMTP module (package export condition `workerd`): the mail library
 * needs Node sockets, so it stays out of that bundle and a configured URL is refused at startup.
 */
export const smtp: EmailModule = {
  env: "OPENMERS_SMTP_URL",
  expects: "a Node server; on Cloudflare Workers use another e-mail module",
  create() {
    throw new Error("SMTP does not run on Workers")
  },
}
