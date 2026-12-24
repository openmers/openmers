import { channels, giftCards } from "@openmers/db"
import { eq } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../ctx"
import { affected, type Platform } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { buildNotifyStatements, toNotificationLang } from "../notify"
import {
  generateGiftCardCode,
  giftCardLast4,
  hashGiftCardCode,
  normalizeGiftCardCode,
} from "./codes"
import { GiftCardError, type GiftCardView } from "./types"

export const GIFT_CARD_NOTE_MAX = 200
/** Upper bound in minor units: a typo (extra zeros) must not mint an unbounded store credit balance. */
export const GIFT_CARD_AMOUNT_MAX = 100_000_000

export type CreateGiftCardInput = {
  amount: number
  currency: string
  note?: string | null
  expiresAt?: number | null
  channelId: number
  /** Defaults to the actor's admin id; explicit for callers without an admin actor. */
  createdBy?: number
  actor?: CtxActor
  now?: number
  requestId?: string
  /** Mails the code; the plain code leaves the shop only this way or by hand. */
  sendTo?: { email: string; message?: string; lang: string; url?: string }
}

export type CreateGiftCardResult = { code: string; giftCard: GiftCardView }

function normalizeCurrency(currency: string): string {
  const value = currency.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(value)) {
    throw new GiftCardError("INVALID_INPUT", "currency must be a 3-letter code")
  }
  return value
}

export function normalizeNote(note: string | null | undefined): string | null {
  if (note === null || note === undefined) return null
  const trimmed = note.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > GIFT_CARD_NOTE_MAX) {
    throw new GiftCardError("INVALID_INPUT", "note must be at most 200 characters")
  }
  return trimmed
}

export function normalizeExpiresAt(
  expiresAt: number | null | undefined,
  now: number,
): number | null {
  if (expiresAt === null || expiresAt === undefined) return null
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0) {
    throw new GiftCardError(
      "INVALID_INPUT",
      "expiresAt must be a positive epoch millisecond integer",
    )
  }
  if (expiresAt <= now) throw new GiftCardError("INVALID_INPUT", "expiresAt must be in the future")
  return expiresAt
}

function moneyText(amount: number, currency: string, lang: string): string {
  const format = new Intl.NumberFormat(lang, { style: "currency", currency })
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

/**
 * Creates one active gift card and returns its plain code once, together with the stored row fields.
 * Only the SHA-256 hash of the normalized code is persisted; an audit row records the creation.
 */
export async function createGiftCard(
  platform: Pick<Platform, "atomic" | "batch" | "db">,
  input: CreateGiftCardInput,
): Promise<CreateGiftCardResult> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new GiftCardError("INVALID_INPUT", "amount must be a positive integer")
  }
  const createdBy =
    input.createdBy ?? (input.actor?.type === "admin" ? (input.actor.id ?? null) : null)
  if (createdBy === null) {
    throw new GiftCardError("FORBIDDEN", "only a signed-in admin can create gift cards")
  }
  if (input.amount > GIFT_CARD_AMOUNT_MAX) {
    throw new GiftCardError("INVALID_INPUT", `amount must be at most ${GIFT_CARD_AMOUNT_MAX}`)
  }
  const currency = normalizeCurrency(input.currency)
  // Redeemed credit is held in the card currency; one the channel never prices would lock the money.
  const [channelRows = []] = await platform.batch([
    platform.db
      .select({ currencies: channels.currencies })
      .from(channels)
      .where(eq(channels.id, input.channelId))
      .toSQL(),
  ])
  const raw = channelRows[0]?.currencies
  const supported: unknown = typeof raw === "string" ? JSON.parse(raw) : raw
  if (!Array.isArray(supported) || !supported.includes(currency)) {
    throw new GiftCardError("INVALID_INPUT", "currency is not supported by this channel")
  }
  const note = normalizeNote(input.note)
  const now = input.now ?? Date.now()
  const expiresAt = normalizeExpiresAt(input.expiresAt, now)
  const actor = input.actor ?? ANONYMOUS_ACTOR

  const code = generateGiftCardCode()
  const normalized = normalizeGiftCardCode(code)
  const codeHash = await hashGiftCardCode(normalized)
  const codeLast4 = giftCardLast4(normalized)
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.gift_cards)

  const mail = input.sendTo
    ? await buildNotifyStatements(platform, {
        now,
        sourcePublicId: publicId,
        type: "gift_card",
        salesChannelId: input.channelId,
        lang: toNotificationLang(input.sendTo.lang),
        recipient: input.sendTo.email,
        data: {
          amount: moneyText(input.amount, currency, input.sendTo.lang),
          code,
          message: input.sendTo.message?.trim() || undefined,
          expires:
            expiresAt === null
              ? undefined
              : new Intl.DateTimeFormat(input.sendTo.lang, {
                  dateStyle: "long",
                  timeZone: "UTC",
                }).format(expiresAt),
          url: input.sendTo.url,
        },
      })
    : []

  const result = await platform.atomic([
    platform.db
      .insert(giftCards)
      .values({
        publicId,
        channelId: input.channelId,
        codeHash,
        codeLast4,
        amount: input.amount,
        currency,
        note,
        status: "active",
        redeemedByCustomerId: null,
        redeemedAt: null,
        expiresAt,
        createdBy,
        createdAt: now,
      })
      .toSQL(),
    auditStatement(
      platform.db,
      {
        actor: auditActorOf(actor),
        action: "giftCards:create",
        entityType: "gift_card",
        entityPublicId: publicId,
        channelId: input.channelId,
        after: {
          publicId,
          amount: input.amount,
          currency,
          codeLast4,
          note,
          expiresAt,
          ...(input.sendTo ? { mailed: true } : {}),
        },
        requestId: input.requestId,
      },
      now,
    ),
    ...mail,
  ])
  if (!affected(result, 0)) throw new GiftCardError("CONFLICT", "gift card could not be created")

  return {
    code,
    giftCard: {
      publicId,
      amount: input.amount,
      currency,
      note,
      codeLast4,
      status: "active",
      expiresAt,
      redeemedAt: null,
      redeemedByCustomerId: null,
      createdAt: now,
    },
  }
}
