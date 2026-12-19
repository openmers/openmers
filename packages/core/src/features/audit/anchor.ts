import { auditAnchors, auditLog } from "@openmers/db"
import { and, asc, desc, eq, gte, isNotNull, lte } from "drizzle-orm"
import type { Db, Platform, Storage } from "../../platform"
import { type AnchorKek, anchorSignature, hasValidSignature } from "./anchorCrypto"
import type { AuditArchive } from "./archive"
import { archiveMonthKeys, descriptorMatches, findArchiveContent } from "./archiveProof"

export {
  type AnchorKek,
  anchorPayload,
  anchorSignature,
} from "./anchorCrypto"

export type AnchorRow = typeof auditAnchors.$inferSelect

export type WriteAnchorResult =
  | { status: "written" | "exists"; anchor: AnchorRow }
  | { status: "skipped"; reason: "vault-asleep" | "empty-chain" }

export type AnchorFailureReason =
  | "forged-signature"
  | "deleted-tail"
  | "changed-hash"
  | "missing-row"

export type VerifyAnchorsInput = {
  kek: AnchorKek
  /** Inclusive `seq` bounds over `last_seq`. */
  from?: number
  to?: number
  /** Storage holding monthly archives; an anchor inside a pruned range is checked there. */
  storage?: Storage
  /** Archive descriptors from the archive job; when given, SHA-256 and header must match too. */
  archives?: readonly AuditArchive[]
}

export type VerifyAnchorsResult = {
  ok: boolean
  checked: number
  firstBad?: { day: number; lastSeq: number; reason: AnchorFailureReason }
}

const DAY_MS = 86_400_000

/** UTC day start (epoch ms) of `now`; the anchor table is keyed by it. */
export function anchorDay(now: number): number {
  return Math.floor(now / DAY_MS) * DAY_MS
}

/**
 * Anchors the latest sealed row for the UTC day of `now`; idempotent per day (`ON CONFLICT DO NOTHING`).
 * Without a KEK (demo mode) no anchor is written: an unsigned anchor would prove nothing.
 */
export async function writeAnchor(
  p: Pick<Platform, "db" | "secrets">,
  now: number,
): Promise<WriteAnchorResult> {
  const kek = p.secrets.kek
  if (kek === undefined || kek === "") return { status: "skipped", reason: "vault-asleep" }

  const [latest] = await p.db
    .select({ seq: auditLog.seq, rowHash: auditLog.rowHash })
    .from(auditLog)
    .where(isNotNull(auditLog.rowHash))
    .orderBy(desc(auditLog.seq))
    .limit(1)
  if (latest === undefined || latest.rowHash === null) {
    return { status: "skipped", reason: "empty-chain" }
  }

  const day = anchorDay(now)
  const [existing] = await p.db
    .select()
    .from(auditAnchors)
    .where(eq(auditAnchors.day, day))
    .limit(1)
  if (existing) return { status: "exists", anchor: existing }

  const signature = await anchorSignature(kek, {
    day,
    lastSeq: latest.seq,
    lastHash: latest.rowHash,
  })
  await p.db
    .insert(auditAnchors)
    .values({
      day,
      lastSeq: latest.seq,
      lastHash: latest.rowHash,
      signature,
      createdAt: now,
    })
    .onConflictDoNothing({ target: auditAnchors.day })

  const [row] = await p.db.select().from(auditAnchors).where(eq(auditAnchors.day, day)).limit(1)
  if (!row) throw new Error("audit anchor insert left no row")
  return { status: row.signature === signature ? "written" : "exists", anchor: row }
}

/** Archived row hash for an anchor whose row was pruned; `found` means an archive covers its seq. */
async function archivedAnchorHash(
  input: VerifyAnchorsInput,
  anchor: AnchorRow,
): Promise<{ found: boolean; rowHash?: string }> {
  if (input.storage === undefined) return { found: false }
  const keys =
    input.archives && input.archives.length > 0
      ? input.archives.map((archive) => archive.key)
      : archiveMonthKeys(anchor.day)

  const found = await findArchiveContent(input.storage, keys, (content, key) => {
    if (!descriptorMatches(input.archives, key, content)) return false
    return content.header.firstSeq <= anchor.lastSeq && anchor.lastSeq <= content.header.lastSeq
  })
  if (!found) return { found: false }
  const row = found.content.rows.find((entry) => entry.seq === anchor.lastSeq)
  return { found: true, rowHash: row?.rowHash }
}

/**
 * Recomputes every anchor whose `last_seq` falls in the range:
 * - a wrong HMAC is a forged anchor (someone with database write access, but not the KEK);
 * - a chain whose last sealed seq is below an anchor's seq means the tail was deleted;
 * - a different row hash at the anchored seq means rows were rewritten and re-sealed
 *   (SHA-256 alone cannot stop that; the anchor can);
 * - an anchor whose row was pruned is compared with the row hash stored in its archive, so a
 *   changed hash is still caught while a correctly archived row is not reported as missing.
 */
export async function verifyAnchors(
  db: Db,
  input: VerifyAnchorsInput,
): Promise<VerifyAnchorsResult> {
  const filters = []
  if (input.from !== undefined) filters.push(gte(auditAnchors.lastSeq, input.from))
  if (input.to !== undefined) filters.push(lte(auditAnchors.lastSeq, input.to))

  const anchors = await db
    .select()
    .from(auditAnchors)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(auditAnchors.day))
  if (anchors.length === 0) return { ok: true, checked: 0 }

  const [tail] = await db
    .select({ seq: auditLog.seq })
    .from(auditLog)
    .where(isNotNull(auditLog.rowHash))
    .orderBy(desc(auditLog.seq))
    .limit(1)
  const latestSeq = tail?.seq ?? 0

  let checked = 0
  for (const anchor of anchors) {
    const fail = (reason: AnchorFailureReason): VerifyAnchorsResult => ({
      ok: false,
      checked,
      firstBad: { day: anchor.day, lastSeq: anchor.lastSeq, reason },
    })

    if (!(await hasValidSignature(input.kek, anchor))) return fail("forged-signature")
    if (latestSeq < anchor.lastSeq) return fail("deleted-tail")

    const [row] = await db
      .select({ rowHash: auditLog.rowHash })
      .from(auditLog)
      .where(and(eq(auditLog.seq, anchor.lastSeq), isNotNull(auditLog.rowHash)))
      .limit(1)
    if (row === undefined || row.rowHash === null) {
      const archived = await archivedAnchorHash(input, anchor)
      if (!archived.found || archived.rowHash === undefined) return fail("missing-row")
      if (archived.rowHash !== anchor.lastHash) return fail("changed-hash")
      checked += 1
      continue
    }
    if (row.rowHash !== anchor.lastHash) return fail("changed-hash")
    checked += 1
  }

  return { ok: true, checked }
}
