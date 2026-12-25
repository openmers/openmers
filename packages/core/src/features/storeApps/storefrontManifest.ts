import { APP_PLACES, type AppPlace, isAppPlace } from "@openmers/contract/appPlaces"
import { z } from "zod"
import { type LocalText, localText } from "./checkoutManifest"
import type { StoreAppManifest } from "./manifest"

const view = z.string().regex(/\.[jt]sx$/, "a .tsx or .jsx file")

/** Function run with the component's props as input before it is shown; it gets the answer as `loaded`. */
export const loadName = z.string().max(40).optional()

const part = z.strictObject({ file: view, load: loadName }).optional()
const places = Object.fromEntries(APP_PLACES.map((place) => [place, part])) as Record<
  AppPlace,
  typeof part
>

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
        load: loadName,
      }),
    )
    .max(10)
    .refine((pages) => new Set(pages.map(({ path }) => path)).size === pages.length, {
      message: "two pages have the same path",
    })
    .default([]),
  /** Parts on pages the shop already has. With `cart` its views may also put items into the visitor's cart. */
  ...places,
  functions: z.array(z.string()).max(20).default([]),
})

/** One of `APP_PLACES`, or `page:` and the page's path. */
export type StorefrontView = string

/** The places where the app has a part. */
export const placesOf = ({ storefront }: StoreAppManifest): AppPlace[] =>
  APP_PLACES.filter((place) => storefront?.[place] !== undefined)

/** A view's component file and the function run for it, or `null` when the app has none of that name. */
export function storefrontView(manifest: StoreAppManifest, name: StorefrontView) {
  if (isAppPlace(name)) return manifest.storefront?.[name] ?? null
  return manifest.storefront?.pages.find(({ path }) => `page:${path}` === name) ?? null
}

/** View → function to run for it at once. */
export function loadsOf(manifest: StoreAppManifest): Record<StorefrontView, string> {
  const pages = manifest.storefront?.pages.map(({ path }) => `page:${path}`) ?? []
  return Object.fromEntries(
    [...placesOf(manifest), ...pages].flatMap((name) => {
      const load = storefrontView(manifest, name)?.load
      return load === undefined ? [] : [[name, load]]
    }),
  )
}

export type StorefrontApp = {
  key: string
  pages: { path: string; title: LocalText }[]
  /** Where it has a part. */
  places: AppPlace[]
  product: boolean
  version: number
  loads: Record<StorefrontView, string>
}
