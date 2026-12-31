import { RpcError } from "@openmers/contract/client"
import type { ShopClient } from "./api"
import { createShopApi, getChannelInfo } from "./api"
import { addAll, addBundle, extraLines } from "./offers/bundlePost"
import { cartDrawerPath } from "./offers/cartDrawerPath"
import { visiblePath } from "./pageAddress"
import { personalizationFromFormData } from "./personalization"
import {
  MAX_UPLOAD_BODY,
  UploadRefused,
  uploadPersonalizationImages,
} from "./personalizationUpload"
import { buildPath, parsePath } from "./routes"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Cart mutations for the JS-free storefront. `runCartAction` is pure orchestration over FormData and
// the shop client, so it is unit-tested without Astro; `handleCartPost` adapts it to a request.

export type CartErrorCode =
  | "add_failed"
  | "update_failed"
  | "remove_failed"
  | "coupon_failed"
  | "personalization_failed"
  | "invalid_quantity"
  | "quantity_limit"
  | "unknown_action"

/** The field an INVALID_INPUT names in `data.field`. */
function refusedKey(error: unknown): string | null {
  if (!(error instanceof RpcError) || error.code !== "INVALID_INPUT") return null
  const key = (error.data as { field?: { key?: unknown } } | undefined)?.field?.key
  return typeof key === "string" ? key : null
}

// The API refuses a bad or disallowed personalization; surface it apart from a generic add failure.
const isPersonalizationError = (error: unknown): boolean => refusedKey(error) !== null

const FAILURES = {
  add: "add_failed",
  update: "update_failed",
  remove: "remove_failed",
} as const

function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

/** Integer 1..9999; anything else is a bad quantity. */
function parseQuantity(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return null
  const quantity = Number(value.trim())
  return quantity >= 1 && quantity <= 9999 ? quantity : null
}

/** Runs one cart action and returns the redirect target (cart path or `?error=<known code>`). */
export async function runCartAction(
  formData: FormData,
  api: ShopClient,
  cartPath: string,
): Promise<string> {
  const fail = (code: CartErrorCode) => `${cartPath}?error=${code}`
  const action = field(formData, "action")

  if (action === "add" || action === "update" || action === "remove") {
    const variant = field(formData, "variant")
    const lineKey = field(formData, "lineKey")
    // A line without personalization has an empty lineKey, which is a valid value.
    if (!variant) return fail(FAILURES[action])
    try {
      if (action === "remove") {
        await api.cart.removeLine({ variant, lineKey, view: false })
      } else {
        const typed = parseQuantity(formData.get("quantity"))
        if (typed === null) return fail("invalid_quantity")
        // the − and + buttons beside the field; less than the smallest quantity takes the item out
        const step = Number(field(formData, "step")) || 0
        const quantity = typed + step
        if (step < 0 && quantity < (Number(field(formData, "min")) || 1)) {
          await api.cart.removeLine({ variant, lineKey, view: false })
          return cartPath
        }
        if (action === "add") {
          const images = await uploadPersonalizationImages(formData, api)
          const fields = { ...personalizationFromFormData(formData), ...images }
          const personalization = Object.keys(fields).length > 0 ? fields : undefined
          await api.cart.addLine({
            variant,
            quantity,
            view: false,
            ...(personalization ? { personalization } : {}),
          })
          if (!(await addAll(extraLines(formData), api))) return fail("add_failed")
        } else await api.cart.updateLine({ variant, lineKey, quantity, view: false })
      }
      return cartPath
    } catch (error) {
      if (refusedKey(error) === "quantity") return fail("quantity_limit")
      if (action === "add" && (error instanceof UploadRefused || isPersonalizationError(error))) {
        return fail("personalization_failed")
      }
      return fail(FAILURES[action])
    }
  }

  if (action === "bundle") {
    const added = await addBundle(formData, api).catch(() => false)
    return added ? cartPath : fail("add_failed")
  }

  if (action === "coupon-apply" || action === "coupon-remove") {
    const code = field(formData, "code")
    if (!code) return fail("coupon_failed")
    try {
      if (action === "coupon-apply") await api.cart.applyCoupon({ code })
      else await api.cart.removeCoupon({ code })
      return cartPath
    } catch {
      return fail("coupon_failed")
    }
  }

  return fail("unknown_action")
}

export type CartPostContext = VisitorContext & {
  request: Request
  url: URL
}

/**
 * Intercepts a POST to the localized cart path, runs the action and returns a 303 back to the cart
 * (with every `Set-Cookie` the API set). Returns `null` for any other request so the page renders.
 */
export async function handleCartPost(context: CartPostContext): Promise<Response | null> {
  if (context.request.method !== "POST") return null
  const info = await getChannelInfo()
  const parsed = parsePath(visiblePath(context), {
    defaultLang: info.defaultLang,
    langs: info.langs,
  })
  if (!parsed || "redirect" in parsed || parsed.section !== "cart" || parsed.slug) return null

  // Image files ride on a multipart body: read it only when it declares a bounded size.
  const sent = context.request.headers
  const multipart = sent.get("content-type")?.startsWith("multipart/") ?? false
  const length = Number(sent.get("content-length") ?? (multipart ? Number.NaN : 0))
  if (!(length <= MAX_UPLOAD_BODY)) {
    return new Response("Request too large", {
      status: 413,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  }
  const visitor = visitorFrom(context)
  const api = createShopApi(parsed.lang, visitor)
  const formData = await context.request.formData()
  const cartPath =
    formData.get("drawer") === "1"
      ? cartDrawerPath(parsed.lang, info.defaultLang)
      : buildPath({ lang: parsed.lang, section: "cart" }, info.defaultLang)
  const location = await runCartAction(formData, api, cartPath)

  const headers = new Headers({ location, "cache-control": "no-store" })
  copyResponseCookies(visitor, headers)
  return new Response(null, { status: 303, headers })
}
