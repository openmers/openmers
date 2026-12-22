import { carts, phoneCodes } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { Ctx } from "../../../ctx"
import { affected, sqlStatement } from "../../../platform"
import { hashToken, newPublicId } from "../../ids"
import { enqueueStatement } from "../../outbox"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** A code, and a confirmed number, count this long. */
const VALID_MS = 30 * MINUTE
const RESEND_MS = MINUTE
const MAX_ATTEMPTS = 5
const MAX_SENDS = 5
/** Per number and per channel: someone else's phone, and the shop's SMS bill, are at stake. */
const MAX_PER_PHONE_DAY = 5
// shortcut: a fixed ceiling, make it a setting when a shop takes more cash orders than this.
const MAX_PER_CHANNEL_HOUR = 200

export type PhoneConfirmation = "confirmed" | "sent" | "wrong" | "limit"

/** Six digits without modulo bias worth speaking of. */
function newCode(): string {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1))
  return String(value % 1_000_000).padStart(6, "0")
}

/**
 * Confirms that the buyer holds `phone` (E.164). Without a code it sends one, at most once a minute;
 * asking again sooner answers `sent` for the code already on its way.
 */
export async function confirmPhone(
  ctx: Pick<Ctx, "platform" | "channel" | "lang" | "now">,
  input: { cartPublicId: string; phone: string; code?: string },
): Promise<PhoneConfirmation> {
  const { db } = ctx.platform
  const [row] = await db
    .select({ cartId: carts.id, code: phoneCodes })
    .from(carts)
    .leftJoin(phoneCodes, eq(phoneCodes.cartId, carts.id))
    .where(eq(carts.publicId, input.cartPublicId))
    .limit(1)
  if (!row) return "wrong"
  const current = row.code?.phone === input.phone ? row.code : null
  if (current?.verifiedAt && current.verifiedAt > ctx.now - VALID_MS) return "confirmed"

  // a code for an earlier number, or one that ran out, is answered with a new message
  const live = current !== null && current.sentAt > ctx.now - VALID_MS
  if (input.code && live) return checkCode(ctx, row.cartId, input.phone, input.code)
  if (current && !current.verifiedAt && current.sentAt > ctx.now - RESEND_MS) return "sent"
  return sendCode(ctx, row.cartId, input.phone)
}

async function checkCode(
  ctx: Pick<Ctx, "platform" | "now">,
  cartId: number,
  phone: string,
  code: string,
): Promise<PhoneConfirmation> {
  const usable = sql`"cart_id" = ${cartId} AND "phone" = ${phone} AND "sent_at" > ${ctx.now - VALID_MS}`
  // the try is counted before the code is compared, so parallel guesses cannot share one
  const counted = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "phone_codes" SET "attempts" = "attempts" + 1
      WHERE ${usable} AND "attempts" < ${MAX_ATTEMPTS}`),
  ])
  if (!affected(counted, 0)) return "limit"
  const hash = await hashToken(`${cartId}:${code.replace(/\D/g, "")}`)
  const matched = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "phone_codes" SET "verified_at" = ${ctx.now}
      WHERE ${usable} AND "code_hash" = ${hash}`),
  ])
  return affected(matched, 0) ? "confirmed" : "wrong"
}

async function sendCode(
  ctx: Pick<Ctx, "platform" | "channel" | "lang" | "now">,
  cartId: number,
  phone: string,
): Promise<PhoneConfirmation> {
  const code = newCode()
  const hash = await hashToken(`${cartId}:${code}`)
  const sentSince = (since: number) => sql`SELECT coalesce(sum("sends"), 0) FROM "phone_codes"
    WHERE "sent_at" > ${since}`
  const allowed = sql`(${sentSince(ctx.now - 24 * HOUR)} AND "phone" = ${phone}) < ${MAX_PER_PHONE_DAY}
    AND (${sentSince(ctx.now - HOUR)}) < ${MAX_PER_CHANNEL_HOUR}`
  const written = await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "phone_codes"
        ("cart_id", "phone", "code_hash", "sent_at", "sends", "attempts", "verified_at")
      SELECT ${cartId}, ${phone}, ${hash}, ${ctx.now}, 1, 0, NULL WHERE ${allowed}
      ON CONFLICT ("cart_id") DO UPDATE SET "phone" = excluded."phone",
        "code_hash" = excluded."code_hash", "sent_at" = excluded."sent_at", "attempts" = 0,
        "verified_at" = NULL, "sends" = "phone_codes"."sends" + 1
      WHERE "phone_codes"."sends" < ${MAX_SENDS}`),
    enqueueStatement(
      ctx.platform.db,
      {
        publicId: newPublicId("evt_"),
        kind: "notify",
        event: "notify.send",
        payload: {
          type: "phone_code",
          channel: "sms",
          salesChannelId: ctx.channel.id,
          lang: ctx.lang,
          recipient: phone,
          data: { code },
        },
      },
      ctx.now,
      sql`EXISTS (SELECT 1 FROM "phone_codes" WHERE "cart_id" = ${cartId} AND "code_hash" = ${hash})`,
    ),
  ])
  return affected(written, 0) ? "sent" : "limit"
}
