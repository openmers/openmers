import { z } from "zod"
import { locales } from "../../../lib/locale"
import type { Platform } from "../../../platform"
import { loadChannels } from "../../channels"
import { getSettings, registerSetting, resolveSetting, setSetting } from "../../settings"
import { createPage } from "../createPage"
import { getPage } from "../getPage"
import {
  auditActorOf,
  type PageAdminCtx,
  type PageDetail,
  PageError,
  type PageTranslationInput,
} from "../types"
import { updatePage } from "../updatePage"
import { storeAssignment } from "./legalRoleAssignment"
import { LEGAL_PAGE_ROLES, type LegalPageRole, resolveLegalPages } from "./legalRoles"
import { policyTemplate } from "./templates"

const AUTOMATED_KEY = "legal.automated"
const automatedSchema = z.partialRecord(z.enum(LEGAL_PAGE_ROLES), z.string())

/** Policy → the page that follows our text. It stops counting once the policy is another page. */
registerSetting(AUTOMATED_KEY, { schema: automatedSchema, default: {}, scopes: ["channel"] })

type Read = Pick<PageAdminCtx, "platform" | "channel">

async function stored({ platform, channel }: Read) {
  const rows = await getSettings(platform.db, [{ scope: "channel", scopeId: channel.id }])
  const parsed = automatedSchema.safeParse(resolveSetting(AUTOMATED_KEY, rows, channel.id))
  return parsed.success ? parsed.data : {}
}

/** A legal notice names things no setting knows, so it is always written by hand. */
export const canAutomate = (role: LegalPageRole) => role !== "legal-notice"

/** Policies of the channel whose page is kept equal to our text. */
export async function automatedRoles(ctx: Read): Promise<LegalPageRole[]> {
  const [flags, mapping] = await Promise.all([
    stored(ctx),
    resolveLegalPages(ctx.platform.db, ctx.channel.id),
  ])
  return LEGAL_PAGE_ROLES.filter((role) => flags[role] && flags[role] === mapping[role])
}

export async function setAutomated(
  ctx: PageAdminCtx,
  role: LegalPageRole,
  pageId: string | undefined,
): Promise<void> {
  const flags = await stored(ctx)
  if (flags[role] === pageId) return
  const { [role]: _, ...others } = flags
  const value = pageId ? { ...others, [role]: pageId } : others
  await setSetting(
    ctx.platform,
    { scope: "channel", scopeId: ctx.channel.id, key: AUTOMATED_KEY, value },
    ctx.now,
    auditActorOf(ctx),
  )
}

/** Our text in every language of the shop we have it in, and always in its own language. */
function texts(ctx: Read, role: LegalPageRole, page: PageDetail | null): PageTranslationInput[] {
  const { defaultLang, langs } = ctx.channel
  const ours = [...new Set([defaultLang, ...langs])].filter(
    (lang) =>
      lang === defaultLang || locales.some((locale) => locale === lang.toLowerCase().split("-")[0]),
  )
  return [
    ...(page?.translations ?? []).filter(({ lang }) => !ours.includes(lang)),
    ...ours.map((lang) => ({
      ...page?.translations.find((item) => item.lang === lang),
      lang,
      ...policyTemplate(role, lang),
    })),
  ]
}

/** Publishes our text for a policy and keeps it so; what was written there is replaced. */
export async function automatePolicy(
  ctx: PageAdminCtx,
  role: LegalPageRole,
): Promise<{ publicId: string; version: number }> {
  if (!canAutomate(role)) throw new PageError("INVALID_INPUT", "this policy is written by hand")
  const mapping = await resolveLegalPages(ctx.platform.db, ctx.channel.id)
  const id = mapping[role]
  const page = id ? await getPage(ctx, id) : null
  let saved: { publicId: string; version: number }
  if (page?.channelIds.includes(ctx.channel.publicId)) {
    saved = await updatePage(ctx, {
      publicId: page.publicId,
      version: page.version,
      translations: texts(ctx, role, page),
      patch: {
        status: "published",
        ...(page.publishedAt && page.publishedAt > ctx.now ? { publishedAt: ctx.now } : {}),
      },
    })
  } else {
    saved = await createPage(ctx, { status: "published", translations: texts(ctx, role, null) })
    await storeAssignment(ctx, { ...mapping, [role]: saved.publicId })
  }
  await setAutomated(ctx, role, saved.publicId)
  return saved
}

/** An automated text would be overwritten again, so it is not edited among the pages. */
export async function assertNotAutomated(ctx: Read, publicId: string): Promise<void> {
  const [roles, mapping] = await Promise.all([
    automatedRoles(ctx),
    resolveLegalPages(ctx.platform.db, ctx.channel.id),
  ])
  if (roles.some((role) => mapping[role] === publicId)) {
    throw new PageError(
      "CONFLICT",
      "this page is an automated policy; turn that off under Settings → Policies to edit it",
    )
  }
}

/** After an update of our texts or a new shop language: rewrites the automated pages that differ. */
export async function syncAutomatedPolicies(platform: Platform, now: number): Promise<number> {
  let changed = 0
  for (const channel of await loadChannels(platform)) {
    const ctx: PageAdminCtx = {
      platform,
      channel,
      now,
      lang: channel.defaultLang,
      actor: { type: "anonymous", permissions: new Set() },
      requestId: "policies.sync",
    }
    const mapping = await resolveLegalPages(platform.db, channel.id)
    for (const role of await automatedRoles(ctx)) {
      const page = await getPage(ctx, mapping[role] ?? "")
      if (!page) continue
      const same = texts(ctx, role, page).every(({ lang, title, bodyMd }) =>
        page.translations.some(
          (item) => item.lang === lang && item.title === title && item.bodyMd === bodyMd,
        ),
      )
      if (same) continue
      await updatePage(ctx, {
        publicId: page.publicId,
        version: page.version,
        translations: texts(ctx, role, page),
        patch: {},
      })
      changed += 1
    }
  }
  return changed
}
