import { savedViews } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import { DomainError, registerDomainStatus } from "../../errors"
import { affected, guardedInsertStatement, type Platform } from "../../platform"
import { newPublicId } from "../ids"

const STATUS = { CONFLICT: 409, NOT_FOUND: 404 } as const
registerDomainStatus(STATUS)

export class SavedViewError extends DomainError<keyof typeof STATUS> {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

/** Views one person can keep per list. */
export const SAVED_VIEWS_MAX = 25

type P = Pick<Platform, "db" | "atomic">
type Owner = { adminId: number; screen: string }

export function listSavedViews(p: P, { adminId, screen }: Owner) {
  return p.db
    .select({
      id: savedViews.publicId,
      name: savedViews.name,
      filters: savedViews.filters,
      hidden: savedViews.hidden,
    })
    .from(savedViews)
    .where(and(eq(savedViews.adminId, adminId), eq(savedViews.screen, screen)))
    .orderBy(asc(savedViews.id))
}

export async function createSavedView(
  p: P,
  input: Owner & {
    name: string
    filters: Record<string, string>
    hidden: string[]
    now: number
  },
): Promise<{ id: string }> {
  const { now, ...view } = input
  const publicId = newPublicId("viw_")
  const result = await p.atomic([
    guardedInsertStatement(
      savedViews,
      { publicId, ...view, createdAt: now },
      sql`(SELECT count(*) FROM ${savedViews} WHERE ${savedViews.adminId} = ${view.adminId}
        AND ${savedViews.screen} = ${view.screen}) < ${SAVED_VIEWS_MAX}`,
    ),
  ])
  if (!affected(result, 0)) {
    throw new SavedViewError("CONFLICT", `a list keeps up to ${SAVED_VIEWS_MAX} views`)
  }
  return { id: publicId }
}

export async function deleteSavedView(p: P, input: { adminId: number; id: string }) {
  const result = await p.atomic([
    p.db
      .delete(savedViews)
      .where(and(eq(savedViews.publicId, input.id), eq(savedViews.adminId, input.adminId)))
      .toSQL(),
  ])
  if (!affected(result, 0)) throw new SavedViewError("NOT_FOUND", "view not found")
}
