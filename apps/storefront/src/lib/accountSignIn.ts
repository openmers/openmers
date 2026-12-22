import { ACCOUNT_ERROR, type AccountActionContext, email, path, raw, withError } from "./account"
import type { ShopClient } from "./api"
import { keepNext, safeNextPath } from "./nextPath"

/** Success goes back to where the shopper came from, else to the account overview; every failure is one generic message. */
export async function runSignIn(
  formData: FormData,
  api: ShopClient,
  context: AccountActionContext,
): Promise<string> {
  const address = email(formData)
  const password = raw(formData, "password")
  const next = safeNextPath(formData.get("next"))
  const failed = keepNext(withError(path(context, "signIn"), ACCOUNT_ERROR.signInFailed), next)
  if (!address || !password) return failed
  try {
    await api.account.auth.signIn({ email: address, password })
    return next ?? path(context, "overview")
  } catch {
    return failed
  }
}
