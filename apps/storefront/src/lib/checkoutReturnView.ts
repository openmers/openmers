export type CheckoutReturnStatus = "pending" | "failed" | "not_found"

export type CheckoutReturnProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  status: CheckoutReturnStatus
  reservation: string
  returnPath: string
  checkoutPath: string
  cartPath: string
}
