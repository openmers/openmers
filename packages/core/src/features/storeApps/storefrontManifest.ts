import { z } from "zod"
import { type LocalText, localText } from "./checkoutManifest"
import type { StoreAppManifest } from "./manifest"

const view = z.string().regex(/\.[jt]sx$/, "a .tsx or .jsx file")

/** What an app shows to everyone who visits the shop, and which functions they may run. */
export const storefrontSchema = z.strictObject({
  /** `/apps/<app>` for an empty path, else `/apps/<app>/<path>`. */
  pages: z
    .array(
      z.strictObject({
        path: z
          .string()
          .regex(/^[a-z0-9-]{0,60}$/, "small letters, digits and -")
          .default(""),
        title: localText,
        file: view,
      }),
    )
    .max(10)
    .refine((pages) => new Set(pages.map(({ path }) => path)).size === pages.length, {
      message: "two pages have the same path",
    })
    .default([]),
  /** Shown on every product page. */
  product: z.strictObject({ file: view }).optional(),
  /** Shown on the cart page. With it the app's views may also put items into the visitor's cart. */
  cart: z.strictObject({ file: view }).optional(),
  functions: z.array(z.string()).max(20).default([]),
})

/** `product`, `cart`, or `page:` and the page's path. */
export type StorefrontView = string

/** The component file of a view, or `null` when the app has none of that name. */
export function storefrontFile(manifest: StoreAppManifest, name: StorefrontView): string | null {
  if (name === "product") return manifest.storefront?.product?.file ?? null
  if (name === "cart") return manifest.storefront?.cart?.file ?? null
  const page = manifest.storefront?.pages.find(({ path }) => `page:${path}` === name)
  return page?.file ?? null
}

export type StorefrontApp = {
  key: string
  pages: { path: string; title: LocalText }[]
  product: boolean
  cart: boolean
}
