import { PUBLIC_ID_PREFIXES } from "@openmers/db"
import type { Platform } from "../../platform"
import { insertWithPublicId } from "../ids"
import { ensureDefaultTheme } from "../themes"
import { channelIdByPublicId, insertChannelStatement } from "./queries/insertChannel"
import { insertChannelDomainStatement } from "./queries/insertChannelDomain"

export type DefaultChannelInput = {
  /** If not given, an id with the `chn_` prefix is generated (item 6.6). */
  publicId?: string
  code?: string
  currency?: string
  lang?: string
  timezone?: string
  /** If given, becomes the primary domain. */
  domain?: string
  /** Second address the channel answers on, e.g. the admin's own. */
  secondDomain?: string
}

/** Setup wizard step 2 (§3.3): default channel + primary domain in one `atomic()`. EN, USD. */
export async function createDefaultChannel(
  p: Pick<Platform, "db" | "atomic">,
  input: DefaultChannelInput,
  now: number,
): Promise<string> {
  const currency = input.currency ?? "USD"
  const lang = input.lang ?? "en"

  const build = (publicId: string) => {
    const stmts = [
      insertChannelStatement(
        p.db,
        {
          publicId,
          code: input.code ?? "default",
          defaultCurrency: currency,
          currencies: [currency],
          defaultLang: lang,
          langs: [lang],
          timezone: input.timezone ?? "UTC",
          isDefault: true,
        },
        now,
      ),
    ]
    for (const domain of [input.domain, input.secondDomain]) {
      if (!domain) continue
      stmts.push(
        insertChannelDomainStatement(
          p.db,
          { channelId: channelIdByPublicId(publicId), domain, isPrimary: domain === input.domain },
          now,
        ),
      )
    }
    return stmts
  }

  let publicId = input.publicId
  if (publicId) {
    await p.atomic(build(publicId))
  } else {
    publicId = await insertWithPublicId(p, build, { prefix: PUBLIC_ID_PREFIXES.channels })
  }

  // Fresh channel opens on the built-in theme (§34); the seed is idempotent per channel.
  await ensureDefaultTheme(p, publicId, now)
  return publicId
}
