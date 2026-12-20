import { redirects } from "@openmers/db"
import { and, eq, inArray, notInArray } from "drizzle-orm"
import { affected } from "../../platform"
import { auditStatement } from "../audit"
import { REDIRECTS } from "../cache"
import { normalizePath, pathForms } from "./normalizePath"
import { auditActorOf, type RedirectStatus, type SeoAdminCtx, SeoAdminError } from "./types"

export type UpdateRedirectInput = { fromPath: string; toPath: string; status?: RedirectStatus }

/**
 * Retargets one channel redirect and/or changes its status, with the same validation and one-hop
 * chain collapsing as `createRedirect`; the source path itself is the row key and cannot change.
 */
export async function updateRedirect(
  ctx: SeoAdminCtx,
  input: UpdateRedirectInput,
): Promise<{ fromPath: string; toPath: string; status: RedirectStatus }> {
  const p = ctx.platform
  const db = p.db
  const fromForms = pathForms(input.fromPath)
  const requested = normalizePath(input.toPath)
  if (fromForms[0] === requested) {
    throw new SeoAdminError("INVALID_INPUT", "source and target cannot be the same path")
  }

  const [existing] = await db
    .select({ fromPath: redirects.fromPath, toPath: redirects.toPath, status: redirects.status })
    .from(redirects)
    .where(and(eq(redirects.channelId, ctx.channel.id), inArray(redirects.fromPath, fromForms)))
    .limit(1)
  if (!existing) throw new SeoAdminError("NOT_FOUND", "redirect not found")
  // The stored key is kept as is; a row written before paths were encoded may hold the raw form.
  const fromPath = existing.fromPath

  const status = input.status ?? existing.status
  if (status !== 301 && status !== 302) {
    throw new SeoAdminError("INVALID_INPUT", "status must be 301 or 302")
  }

  const [forwarded] = await db
    .select({ toPath: redirects.toPath })
    .from(redirects)
    .where(
      and(
        eq(redirects.channelId, ctx.channel.id),
        inArray(redirects.fromPath, pathForms(input.toPath)),
      ),
    )
    .limit(1)
  const toPath = forwarded ? normalizePath(forwarded.toPath) : requested
  if (toPath === fromForms[0]) {
    throw new SeoAdminError("INVALID_INPUT", "redirect would point to itself")
  }
  if (toPath === existing.toPath && status === existing.status) {
    return { fromPath, toPath, status }
  }

  const result = await p.atomic([
    auditStatement(
      db,
      {
        actor: auditActorOf(ctx),
        action: "settings:write",
        entityType: "redirect",
        entityPublicId: fromPath,
        channelId: ctx.channel.id,
        before: { fromPath, toPath: existing.toPath, status: existing.status },
        after: { fromPath, toPath, status },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    db
      .update(redirects)
      .set({ toPath, status, updatedAt: ctx.now })
      .where(and(eq(redirects.channelId, ctx.channel.id), eq(redirects.fromPath, fromPath)))
      .toSQL(),
    db
      .update(redirects)
      .set({ toPath, updatedAt: ctx.now })
      .where(
        and(
          eq(redirects.channelId, ctx.channel.id),
          inArray(redirects.toPath, fromForms),
          notInArray(redirects.fromPath, pathForms(toPath)),
        ),
      )
      .toSQL(),
  ])
  if (!affected(result, 1)) throw new SeoAdminError("NOT_FOUND", "redirect not found")
  await p.purge([REDIRECTS])
  return { fromPath, toPath, status }
}
