import { RpcError } from "@openmers/contract/client"
import { describe, expect, it, vi } from "vitest"
import { runChangePassword, runUpdateProfile } from "./accountProfile"
import { toCustomerModel } from "./accountView"
import type { ShopClient } from "./api"

const EN = { lang: "en", defaultLang: "en" }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

function fakeClient() {
  const auth = { changePassword: vi.fn().mockResolvedValue({ ok: true }) }
  const account = { auth, updateProfile: vi.fn().mockResolvedValue({ version: 4 }) }
  return { client: { account } as unknown as ShopClient, auth, account }
}

describe("account profile actions", () => {
  it("saves the trimmed name with the form version", async () => {
    const { client, account } = fakeClient()
    const location = await runUpdateProfile(
      form({ version: "3", firstName: " Ada ", lastName: "" }),
      client,
      EN,
    )
    expect(account.updateProfile).toHaveBeenCalledWith({
      version: 3,
      firstName: "Ada",
      lastName: "",
    })
    expect(location).toBe("/account?status=profile_updated")
  })

  it("sends the birthday only when the form asked for it, empty as none", async () => {
    const { client, account } = fakeClient()
    await runUpdateProfile(form({ version: "3", birthDate: "1990-05-17" }), client, EN)
    await runUpdateProfile(form({ version: "4", birthDate: "" }), client, EN)
    expect(account.updateProfile.mock.calls.map(([input]) => input.birthDate)).toEqual([
      "1990-05-17",
      null,
    ])
  })

  it("refuses a missing version and reports a failed save generically", async () => {
    const { client, account } = fakeClient()
    expect(await runUpdateProfile(form({ firstName: "Ada" }), client, EN)).toBe(
      "/account?error=request_failed",
    )
    expect(account.updateProfile).not.toHaveBeenCalled()
    account.updateProfile.mockRejectedValue(new RpcError("CONFLICT"))
    expect(await runUpdateProfile(form({ version: "1" }), client, EN)).toBe(
      "/account?error=request_failed",
    )
  })

  it("changes the password with the verbatim current password", async () => {
    const { client, auth } = fakeClient()
    const location = await runChangePassword(
      form({ currentPassword: " old-pass ", newPassword: "new-password-1" }),
      client,
      EN,
    )
    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: " old-pass ",
      newPassword: "new-password-1",
    })
    expect(location).toBe("/account?status=password_changed")
    expect(location).not.toContain("pass ")
  })

  it("maps a short new password, a wrong current one and other failures to fixed codes", async () => {
    const { client, auth } = fakeClient()
    const short = await runChangePassword(
      form({ currentPassword: "x", newPassword: "short" }),
      client,
      EN,
    )
    expect(short).toBe("/account?error=invalid_password")
    expect(auth.changePassword).not.toHaveBeenCalled()

    const input = form({ currentPassword: "x", newPassword: "new-password-1" })
    auth.changePassword.mockRejectedValueOnce(new RpcError("INVALID_INPUT"))
    expect(await runChangePassword(input, client, EN)).toBe("/account?error=password_change_failed")
    auth.changePassword.mockRejectedValueOnce(new RpcError("RATE_LIMITED"))
    expect(await runChangePassword(input, client, EN)).toBe("/account?error=request_failed")
  })

  it("prefills the profile form from the account data", () => {
    expect(
      toCustomerModel({ email: "a@b.c", firstName: "Ada", lastName: null, version: 2 }),
    ).toEqual({
      displayName: "Ada",
      email: "a@b.c",
      firstName: "Ada",
      lastName: "",
      birthDate: null,
      version: 2,
    })
  })
})
