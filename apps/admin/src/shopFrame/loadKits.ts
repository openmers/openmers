import type { AppPage } from "@openmers/contract/appFrame"
import { usedOf } from "../appFrame/usedOf"

/** Export → file of `@openmers/shop-ui`, written by `uiParts.ts` when the admin is built. */
declare const __SHOP_UI_PARTS__: Record<string, string>

type Part = Record<string, unknown>
const parts = import.meta.glob<Part>("../../../../packages/shop-ui/src/components/*.tsx")

async function loadShopUi({ modules }: AppPage): Promise<Part> {
  const used = usedOf(modules, "@openmers/shop-ui")
  if (!used) return import("@openmers/shop-ui")
  const files = new Set([...used].flatMap((name) => __SHOP_UI_PARTS__[name] ?? []))
  const loaded = await Promise.all(
    [...files].map((file) => parts[`../../../../packages/shop-ui/src/components/${file}.tsx`]?.()),
  )
  return Object.assign({}, ...loaded)
}

/**
 * The shop's kit, and the admin's for apps from before the shop had its own: those keep the look they were made
 * with until their next version.
 */
export async function loadKits(page: AppPage): Promise<Record<string, unknown>> {
  const old = usedOf(page.modules)?.size !== 0
  const [shopUi, ui] = await Promise.all([
    loadShopUi(page),
    old ? import("./adminKit").then(({ loadUi }) => loadUi(page)) : undefined,
  ])
  return { "@openmers/shop-ui": shopUi, ...(ui ? { "@openmers/ui": ui } : {}) }
}
