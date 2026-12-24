import { contract, RpcError } from "@openmers/contract"
import {
  createFirstAdmin,
  createLocation,
  createPriceList,
  pricesIncludeTaxDefault,
  seedTaxPreset,
  setMenu,
  starterNames,
  taxPresetCountries,
  updateChannel,
} from "@openmers/core"
import { hashPassword } from "better-auth/crypto"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const create = fromContract(contract.admin.setup.create)
const taxCountries = guardOf(contract.admin.setup.taxCountries)

/** Label and storefront path of the all products page, in the languages the paths are translated to. */
const PRODUCTS_LINK: Record<string, [label: string, path: string]> & {
  en: [label: string, path: string]
} = {
  en: ["Products", "/products"],
  tr: ["Ürünler", "/urunler"],
  de: ["Produkte", "/produkte"],
  fr: ["Produits", "/produits"],
  ar: ["المنتجات", "/products"],
  es: ["Productos", "/productos"],
}

/**
 * First-run setup (`/rpc/admin/setup/*`, public; the setup gate closes both after setup).
 * `create`: the call that loses the race gets `SETUP_DONE`. The password is hashed with Better Auth's
 * hasher (login uses the same verifier); core only ever sees the hash. With `store`, the default
 * channel then gets the chosen name, currency, language and timezone; the tax preset joins the same
 * write. A base price list, a warehouse and the theme's two menus follow.
 */
export const setupRoutes = new Hono<RpcEnv>()
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const result = await createFirstAdmin(
      context.platform,
      {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        requestId: context.requestId,
      },
      context.now,
    )
    if (!result.ok) throw new RpcError(result.code)
    const country = input.store?.country ?? ""
    const taxStatements = await seedTaxPreset(context.platform, country, context.now)
    const channel = context.snapshot.channels.find((ch) => ch.isDefault)
    if (input.store && channel) {
      const { name, currency, lang, timezone } = input.store
      const pricesIncludeTax = input.store.pricesIncludeTax ?? pricesIncludeTaxDefault(country)
      await updateChannel(
        context.platform,
        channel.id,
        {
          ...(name ? { statementName: name } : {}),
          defaultCurrency: currency,
          currencies: [currency],
          defaultLang: lang,
          langs: [lang],
          timezone,
          pricesIncludeTax,
        },
        context.now,
        undefined,
        taxStatements,
      )
      const names = starterNames(lang)
      // A product needs a price list and a warehouse before it can be sold.
      await createPriceList(context.ctx, {
        name: names.prices,
        currency,
        type: "base",
        includesTax: pricesIncludeTax,
      })
      await createLocation(context.ctx, { name: names.warehouse, countryCode: country || null })
      // The theme's header and footer read these two; the header starts with the whole catalog.
      const [label, target] = PRODUCTS_LINK[lang.toLowerCase()] ?? PRODUCTS_LINK.en
      await setMenu(context.ctx, {
        handle: "main",
        title: names.mainMenu,
        items: [{ label, targetType: "url", target }],
      })
      await setMenu(context.ctx, { handle: "footer", title: names.footerMenu, items: [] })
      context.invalidateChannels()
    } else if (taxStatements.length > 0) {
      // No store step: still seed the fallback category so product creation works.
      await context.platform.atomic(taxStatements)
    }
    return c.json({ ok: true as const, adminId: result.adminId }, 200)
  })
  .post("/taxCountries", taxCountries, (c) => c.json({ taxCountries: taxPresetCountries() }, 200))
