import { createShop } from "@openmers/app-view/remote/shop"
import type { FromFrame } from "@openmers/contract/appFrame"

export type { ShopItem } from "@openmers/app-view/remote/shop"

/** app-view.html sits in app-frame.html, which sits in a page of the admin. */
export const admin = window.parent.parent

export const send = (message: FromFrame) => admin.postMessage(message, "*")

/** `@openmers/app`, the answers to its calls, and how many the page still waits for. */
export const { shop, settle, openCalls } = createShop(send)
