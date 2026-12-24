import { RpcError } from "@openmers/contract/client"
import type { ShopClient } from "./api"

export type FindOrderProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  /** The shop cannot send mail, so there is no way to get the link. */
  needsEmail: boolean
  /** What was typed, shown again when it could not be used. */
  number: string
  email: string
  statusMessage: string | null
  errorMessage: string | null
}

const text = (form: FormData, name: string) => {
  const value = form.get(name)
  return typeof value === "string" ? value.trim() : ""
}

/** The posted form; the answer never says whether such an order exists. */
export async function submitFindOrder(
  api: ShopClient,
  form: FormData,
): Promise<Pick<FindOrderProps, "number" | "email" | "statusMessage" | "errorMessage">> {
  const typed = { number: text(form, "number"), email: text(form, "email") }
  try {
    await api.orders.sendLink(typed)
    const statusMessage =
      "If the order number and e-mail belong together, the link is on its way to you."
    return { number: "", email: "", statusMessage, errorMessage: null }
  } catch (error) {
    const code = error instanceof RpcError ? error.code : null
    const errorMessage =
      code === "RATE_LIMITED"
        ? "Too many attempts. Please wait a moment and try again."
        : code === "BAD_REQUEST" || code === "INVALID_INPUT"
          ? "Check the order number and e-mail."
          : "Something went wrong. Please try again."
    return { ...typed, statusMessage: null, errorMessage }
  }
}
