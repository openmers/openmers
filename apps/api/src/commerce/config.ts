import {
  bankTransfer,
  type CompiledPromotion,
  cashOnDelivery,
  compilePromotions,
  createPaymentRegistry,
  type ExternalTaxPort,
  fakePayment,
  type GiftRule,
  loadGiftRules,
  loadPaymentMethods,
  loadPromotions,
  loadShippingMethods,
  loadTaxConfig,
  orderSessionPriceLists,
  PAYMENT_HANDLERS,
  type PaymentHandler,
  type PaymentRegistry,
  type Platform,
  payByInvoice,
  registerPaymentHandler,
  type ShippingMethod,
  sqlStatement,
  type TaxConfig,
} from "@openmers/core"
import { sql } from "drizzle-orm"
import { store } from "../store"
import { isFakePaymentEnabled, registerFakePaymentHandler } from "./fakePayment"
import { bindProvider } from "./providerHandler"

type PriceListRow = { id: number; publicId: string; channelId: number; type: string }

/** Commerce configuration held in memory: the cart read then needs only its own two rounds. */
export type CommerceConfig = {
  promotions: Map<number, CompiledPromotion[]>
  shippingMethods: ShippingMethod[]
  tax: TaxConfig
  payments: PaymentRegistry
  priceLists: PriceListRow[]
  /** What the sales tools of each channel give away. */
  gifts: Map<number, GiftRule[]>
  /** External tax service; used only when a channel turns on `tax.externalEnabled`. */
  externalTax?: ExternalTaxPort
}

export type CommerceConfigSource = {
  get(now: number): Promise<CommerceConfig>
  /** Only the price lists: catalogue reads need nothing else, and a Worker request starts empty. */
  priceLists(now: number): Promise<PriceListRow[]>
  /** Drops the cached configuration so the next `get` reloads (after an admin promotion write). */
  invalidate?: () => void
}

/** Built-in manual handlers; apps and tests add theirs (`handlers` option). */
export const BUILT_IN_PAYMENT_HANDLERS: Readonly<Record<string, PaymentHandler>> = {
  bankTransfer,
  cashOnDelivery,
  payByInvoice,
}

/** Makes admin writes accept the store's payment modules; safe to call more than once. */
export function registerStorePayments(): void {
  for (const module of store.payments) {
    if (!PAYMENT_HANDLERS.has(module.handler.code)) registerPaymentHandler(module)
  }
}

async function loadPriceLists(platform: Platform): Promise<PriceListRow[]> {
  const [lists = []] = await platform.batch([
    sqlStatement(sql`SELECT "id", "public_id", "channel_id", "type" FROM "price_lists"`),
  ])
  return lists.map((r) => ({
    id: Number(r.id),
    publicId: String(r.public_id),
    channelId: Number(r.channel_id),
    type: String(r.type),
  }))
}

async function load(
  platform: Platform,
  handlers: Readonly<Record<string, PaymentHandler>>,
  lists: Promise<PriceListRow[]>,
): Promise<CommerceConfig> {
  const [{ rows, links }, shippingMethods, tax, methods, priceLists, gifts] = await Promise.all([
    loadPromotions(platform),
    loadShippingMethods(platform),
    loadTaxConfig(platform),
    loadPaymentMethods(platform),
    lists,
    loadGiftRules(platform),
  ])
  return {
    promotions: compilePromotions(rows, links).byChannel,
    shippingMethods,
    tax,
    payments: createPaymentRegistry(methods, handlers),
    priceLists,
    gifts,
  }
}

/** Keeps one load for `ttlMs`; concurrent callers share it and a failed load is not kept. */
function kept<T>(ttlMs: number, loadValue: (now: number) => Promise<T>) {
  let cached: { at: number; value: Promise<T> } | undefined
  return {
    get(now: number): Promise<T> {
      if (!cached || now - cached.at >= ttlMs) {
        const value = loadValue(now)
        cached = { at: now, value }
        value.catch(() => {
          if (cached?.value === value) cached = undefined
        })
      }
      return cached.value
    },
    drop() {
      cached = undefined
    },
  }
}

/**
 * Loads promotions, shipping methods, tax tables, payment methods and price lists once and keeps
 * them for `ttlMs`; concurrent requests share one load.
 */
// shortcut: time-based refresh plus an explicit `invalidate()` after admin promotion writes; switch to
// a settings-version check like the channel registry if more commerce tables gain admin writes.
export function createCommerceConfig(opts: {
  platform: Platform
  handlers?: Readonly<Record<string, PaymentHandler>>
  /** Public origin (`OPENMERS_PUBLIC_URL`); provider callbacks are built from it. */
  publicUrl?: string
  ttlMs?: number
  /** External tax service; none by default. */
  externalTax?: ExternalTaxPort
}): CommerceConfigSource {
  registerStorePayments()
  // Development only: the unsigned fake handler is never offered (or registered) in production.
  registerFakePaymentHandler()
  const handlers = {
    ...BUILT_IN_PAYMENT_HANDLERS,
    ...Object.fromEntries(
      store.payments.map((module) => [
        module.handler.code,
        bindProvider(opts.platform, module, opts.publicUrl),
      ]),
    ),
    ...(isFakePaymentEnabled() ? { fake: fakePayment } : {}),
    ...opts.handlers,
  }
  const ttlMs = opts.ttlMs ?? 30_000
  const lists = kept(ttlMs, () => loadPriceLists(opts.platform))
  const config = kept(ttlMs, async (now) => ({
    ...(await load(opts.platform, handlers, lists.get(now))),
    externalTax: opts.externalTax,
  }))
  return {
    get: config.get,
    priceLists: lists.get,
    invalidate() {
      config.drop()
      lists.drop()
    },
  }
}

/**
 * Price lists a session may use (`public_id`): the customer's own lists first (company list before
 * group lists, see `selectPriceLists`) then the channel's non-contract lists. Contract lists never
 * leak to guests.
 */
export function sessionPriceLists(
  lists: readonly PriceListRow[],
  channelId: number,
  customerListIds: readonly number[],
): string[] {
  return orderSessionPriceLists(lists, channelId, customerListIds)
}
