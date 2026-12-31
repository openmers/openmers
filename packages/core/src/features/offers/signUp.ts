import {
  asksEmail,
  OFFER_CONFIGS,
  type PopupConfig,
  type PopupPrize,
  popupRewards,
} from "@openmers/contract"
import { offers } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Ctx } from "../../ctx"
import { agreeToMarketing, normalizeEmail, upsertCheckoutCustomer } from "../customers"
import { buildNotifyStatements } from "../notify"
import { addSignup, findSignup, type OfferSignup } from "../offerSignups"
import { givePromotionCode } from "../promotions"
import { statusOf } from "./read"
import { countEvent } from "./stats"
import { OfferError } from "./types"

const DAY_MS = 86_400_000

/** A slice, each as likely as its share of all weights; `pick` is from 0 up to, not including, 1. */
export function drawPrize(prizes: readonly PopupPrize[], pick: number): number | null {
  const all = prizes.reduce((sum, { weight }) => sum + weight, 0)
  let left = pick * all
  for (const [index, { weight }] of prizes.entries()) {
    left -= weight
    if (left < 0) return index
  }
  return null
}

const chance = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32

type SignUpCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now" | "requestId" | "lang">

/** What an address gets: the same again when it was here before. */
async function answer(
  ctx: SignUpCtx,
  offer: { id: number; promotions: string[] },
  config: PopupConfig,
  email: string,
): Promise<{ given: OfferSignup; first: boolean }> {
  const { platform, now } = ctx
  const before = await findSignup(platform.db, offer.id, email)
  if (before) return { given: before, first: false }
  const prize = config.type === "wheel" ? drawPrize(config.prizes, chance()) : null
  const promotion = offer.promotions[popupRewards(config).findIndex((one) => one.prize === prize)]
  const until = config.codeDays > 0 ? now + config.codeDays * DAY_MS : null
  const code = promotion
    ? await givePromotionCode(
        platform,
        { publicId: promotion, prefix: config.codePrefix, expiresAt: until },
        now,
      )
    : null
  const given = { prize, code, expiresAt: code ? until : null }
  const first = await addSignup(platform, { ...given, offerId: offer.id, email }, now)
  // two presses at once: the first one's answer stands
  return first
    ? { given, first }
    : { given: (await findSignup(platform.db, offer.id, email)) ?? given, first }
}

/**
 * An e-mail address left in a live pop-up. The person becomes a customer who still has to agree by the
 * link in a mail, and gets a code of their own when the pop-up promises one.
 */
export async function signUpOffer(
  ctx: SignUpCtx,
  input: { publicId: string; email: string; name?: string; customerId?: number | null },
): Promise<OfferSignup> {
  const { platform, channel, now, lang } = ctx
  const [offer] = await platform.db
    .select()
    .from(offers)
    .where(
      and(
        eq(offers.publicId, input.publicId),
        eq(offers.channelId, channel.id),
        eq(offers.kind, "popup"),
      ),
    )
  const config = offer && OFFER_CONFIGS.popup.safeParse(offer.config).data
  if (!config || !asksEmail(config.type) || statusOf(offer, now) !== "live") {
    throw new OfferError("NOT_FOUND", "pop-up not found")
  }
  const email = normalizeEmail(input.email)
  const { given, first } = await answer(ctx, offer, config, email)
  if (!first) return given

  const person = await upsertCheckoutCustomer(ctx, {
    email,
    channelId: channel.id,
    firstName: input.name || null,
    lastName: null,
    locale: lang,
  })
  await agreeToMarketing(ctx, {
    // a session vouches for its own address only
    customerId: input.customerId === person.customerId ? person.customerId : null,
    email,
    channelId: channel.id,
    textVersion: null,
  })
  const mail =
    given.code && config.mailCode
      ? await buildNotifyStatements(platform, {
          now,
          sourcePublicId: `offer_code:${input.publicId}`,
          type: "offer_code",
          salesChannelId: channel.id,
          lang,
          recipient: email,
          data: {
            code: given.code,
            ...(given.expiresAt
              ? {
                  expires: new Intl.DateTimeFormat(lang, {
                    dateStyle: "long",
                    timeZone: channel.timezone ?? "UTC",
                  }).format(given.expiresAt),
                }
              : {}),
          },
        })
      : []
  await platform.atomic([countEvent(platform.db, offer.id, "signup", now), ...mail])
  return given
}
