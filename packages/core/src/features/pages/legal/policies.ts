import { createPage } from "../createPage"
import { getPage } from "../getPage"
import { type PageAdminCtx, type PageDetail, PageError } from "../types"
import { updatePage } from "../updatePage"
import { automatedRoles, setAutomated } from "./automatedPolicies"
import { storeAssignment } from "./legalRoleAssignment"
import { LEGAL_PAGE_ROLES, type LegalPageRole, resolveLegalPages } from "./legalRoles"

/** What a shop selling to consumers in Turkey must show before and with an order. */
const REQUIRED_TR: readonly LegalPageRole[] = [
  "returns",
  "privacy",
  "distance-sales",
  "pre-information",
]

export type PolicyView = {
  role: LegalPageRole
  required: boolean
  /** The page is kept equal to our text. */
  automated: boolean
  /** Null while the shop has no text for it. */
  page: { publicId: string; version: number; title: string; live: boolean } | null
}

/** The page behind a policy, as long as it still exists. */
export async function policyPage(
  ctx: Pick<PageAdminCtx, "platform" | "channel">,
  role: LegalPageRole,
): Promise<PageDetail | null> {
  const id = (await resolveLegalPages(ctx.platform.db, ctx.channel.id))[role]
  return id ? getPage(ctx, id) : null
}

/** Every written policy of the channel and whether customers can read it now. */
export async function listPolicies(
  ctx: Pick<PageAdminCtx, "platform" | "channel" | "now">,
): Promise<PolicyView[]> {
  const { channel, now } = ctx
  const mapping = await resolveLegalPages(ctx.platform.db, channel.id)
  const automated = await automatedRoles(ctx)
  const turkish = channel.defaultLang.toLowerCase().startsWith("tr")
  return Promise.all(
    LEGAL_PAGE_ROLES.map(async (role) => {
      const id = mapping[role]
      const page = id ? await getPage(ctx, id) : null
      const own = page?.translations.find(({ lang }) => lang === channel.defaultLang)
      return {
        role,
        automated: automated.includes(role),
        required: turkish && REQUIRED_TR.includes(role),
        page: page && {
          publicId: page.publicId,
          version: page.version,
          title: (own ?? page.translations[0])?.title ?? "",
          live:
            page.status === "published" &&
            (page.publishedAt ?? now) <= now &&
            page.channelIds.includes(channel.publicId),
        },
      }
    }),
  )
}

export type SavePolicyInput = {
  role: LegalPageRole
  lang: string
  title: string
  bodyMd: string
  /** Version of the page the text was edited from; a newer one refuses the save. */
  version?: number
}

/** Writes one language of a policy by hand, which ends its automation, and publishes it: the page is made on the first save. */
export async function savePolicy(
  ctx: PageAdminCtx,
  { role, lang, title, bodyMd, version }: SavePolicyInput,
): Promise<{ publicId: string; version: number }> {
  if (bodyMd.trim() === "") throw new PageError("INVALID_INPUT", "the policy has no text")
  const current = await policyPage(ctx, role)
  if (!current?.channelIds.includes(ctx.channel.publicId)) {
    const created = await createPage(ctx, {
      status: "published",
      translations: [{ lang, title, bodyMd }],
    })
    const mapping = await resolveLegalPages(ctx.platform.db, ctx.channel.id)
    await storeAssignment(ctx, { ...mapping, [role]: created.publicId })
    await setAutomated(ctx, role, undefined)
    return created
  }
  const stored = current.translations.find((item) => item.lang === lang)
  const saved = await updatePage(ctx, {
    publicId: current.publicId,
    version: version ?? current.version,
    translations: [
      ...current.translations.filter((item) => item.lang !== lang),
      { ...stored, lang, title, bodyMd },
    ],
    patch: {
      status: "published",
      ...(current.publishedAt && current.publishedAt > ctx.now ? { publishedAt: ctx.now } : {}),
    },
  })
  await setAutomated(ctx, role, undefined)
  return saved
}

/** Takes the policy off the footer and the checkout; its page stays with the other pages. */
export async function removePolicy(ctx: PageAdminCtx, role: LegalPageRole): Promise<void> {
  const mapping = await resolveLegalPages(ctx.platform.db, ctx.channel.id)
  await storeAssignment(ctx, { ...mapping, [role]: null })
  await setAutomated(ctx, role, undefined)
}
