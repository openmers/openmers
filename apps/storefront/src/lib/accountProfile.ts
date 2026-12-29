import { RpcError } from "@openmers/contract/client"
import {
  ACCOUNT_ERROR,
  ACCOUNT_STATUS,
  type AccountActionContext,
  field,
  path,
  raw,
  withError,
  withStatus,
} from "./account"
import { MIN_PASSWORD } from "./accountHints"
import type { ShopClient } from "./api"

// Overview forms of the signed-in customer: name and password. Same redirect-code contract as `account.ts`.

/** Saves the name, and the birthday where the shop asks for it; a stale form (`version` moved) gets the generic error and a reload shows fresh data. */
export async function runUpdateProfile(
  formData: FormData,
  api: ShopClient,
  context: AccountActionContext,
): Promise<string> {
  const page = path(context, "overview")
  const rawVersion = field(formData, "version")
  const version = /^\d+$/.test(rawVersion) ? Number(rawVersion) : Number.NaN
  if (!Number.isSafeInteger(version)) return withError(page, ACCOUNT_ERROR.requestFailed)
  const birthDate = formData.has("birthDate") ? field(formData, "birthDate") || null : undefined
  try {
    await api.account.updateProfile({
      version,
      firstName: field(formData, "firstName"),
      lastName: field(formData, "lastName"),
      ...(birthDate === undefined ? {} : { birthDate }),
    })
  } catch {
    return withError(page, ACCOUNT_ERROR.requestFailed)
  }
  return withStatus(page, ACCOUNT_STATUS.profileUpdated)
}

/** Needs the current password; the API ends the other sessions and renews this one's cookie. */
export async function runChangePassword(
  formData: FormData,
  api: ShopClient,
  context: AccountActionContext,
): Promise<string> {
  const page = path(context, "overview")
  const currentPassword = raw(formData, "currentPassword")
  const newPassword = raw(formData, "newPassword")
  if (!currentPassword) return withError(page, ACCOUNT_ERROR.passwordChangeFailed)
  if (newPassword.length < MIN_PASSWORD) return withError(page, ACCOUNT_ERROR.invalidPassword)
  try {
    await api.account.auth.changePassword({ currentPassword, newPassword })
  } catch (error) {
    const wrong = error instanceof RpcError && error.code === "INVALID_INPUT"
    return withError(page, wrong ? ACCOUNT_ERROR.passwordChangeFailed : ACCOUNT_ERROR.requestFailed)
  }
  return withStatus(page, ACCOUNT_STATUS.passwordChanged)
}
