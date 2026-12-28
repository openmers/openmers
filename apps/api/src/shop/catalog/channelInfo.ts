import { contract } from "@openmers/contract"
import { themeLook } from "@openmers/contract/themeSettings"
import {
  currentSender,
  getCheckoutFields,
  getCheckoutOptions,
  getCustomerEvents,
  getStoreLock,
  listStorefrontApps,
  loadShopAddresses,
  loadShopTexts,
  loadStoreBrand,
  type Platform,
  textIn,
  themeState,
} from "@openmers/core"
import { channelStockLocations, markets, stockLocations } from "@openmers/db"
import { and, asc, eq, isNull } from "drizzle-orm"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"

const shape = contract.shop.catalog.channelInfo
const out = shopOutput(shape)

/** Where the shop's images come from; `null` for a shop without storage. */
function mediaOrigin({ storage }: Pick<Platform, "storage">): string | null {
  try {
    return new URL(storage.url("public/x")).origin
  } catch {
    return null
  }
}

/** `GET /api/catalog/channel-info`: the resolved channel's code, default language and languages. */
export const channelInfoRoute = new Hono<RpcEnv>().get(
  "/channel-info",
  shopQuery(shape),
  async (c) => {
    const { channel, platform } = c.var.rpc.ctx
    const [theme, { logoMediaId: _, ...brand }, options, events, lock, texts, addresses] =
      await Promise.all([
        themeState(platform, channel.id),
        loadStoreBrand(platform, channel.id),
        getCheckoutOptions(platform.db, channel.id),
        getCustomerEvents(platform.db, channel.id),
        getStoreLock(platform.db, channel.id),
        loadShopTexts(platform.db, channel.id),
        loadShopAddresses({ platform, channel }),
      ])
    const [warehouse] = await platform.db
      .select({ country: stockLocations.countryCode })
      .from(channelStockLocations)
      .innerJoin(stockLocations, eq(stockLocations.id, channelStockLocations.locationId))
      .where(and(eq(channelStockLocations.channelId, channel.id), isNull(stockLocations.deletedAt)))
      .orderBy(asc(channelStockLocations.priority), asc(stockLocations.id))
      .limit(1)
    const shopMarkets = await platform.db
      .select({
        id: markets.publicId,
        name: markets.name,
        currency: markets.currency,
        lang: markets.lang,
      })
      .from(markets)
      .where(and(eq(markets.channelId, channel.id), eq(markets.enabled, true)))
      .orderBy(asc(markets.position), asc(markets.id))
    const look = themeLook(theme.settings.published)
    return c.json(
      out({
        code: channel.code,
        name: channel.statementName,
        country: warehouse?.country ?? null,
        type: channel.type,
        defaultLang: channel.defaultLang,
        currency: channel.defaultCurrency,
        langs: [...channel.langs],
        addresses,
        texts,
        // a market may still name a language the shop took out; its pages do not exist
        markets: shopMarkets.map((market) => ({
          ...market,
          lang: channel.langs.includes(market.lang) ? market.lang : channel.defaultLang,
        })),
        customerEvents: { ...events, pixels: events.pixels.filter((pixel) => pixel.enabled) },
        tipPercents: options.tipping ? options.tipPercents : null,
        checkoutFields: await getCheckoutFields(platform.db, channel.id),
        timezone: channel.timezone,
        closed: lock.closed ? { message: lock.message, password: lock.hasPassword } : null,
        themeVars: look.vars,
        themeDarkVars: look.darkVars,
        themeAppearance: look.appearance,
        brand,
        mediaOrigin: mediaOrigin(platform),
        apps: (await listStorefrontApps(platform)).map(({ pages, ...app }) => ({
          ...app,
          pages: pages.map(({ path, title }) => ({
            path,
            title: Object.fromEntries(
              channel.langs.map((lang) => [lang, textIn(title, [lang, channel.defaultLang])]),
            ),
          })),
        })),
        sendsEmail: Boolean(await currentSender(platform, c.var.rpc.notify)),
      }),
      200,
    )
  },
)
