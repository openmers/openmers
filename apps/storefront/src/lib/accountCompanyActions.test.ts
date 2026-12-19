import { RpcError } from "@openmers/contract/client"
import { describe, expect, it, vi } from "vitest"
import { runApplyCompany } from "./accountCompanyActions"
import type { ShopClient } from "./api"

const context = { companyPath: "/account/company", signInPath: "/account/sign-in" }

function companyForm(): FormData {
  const data = new FormData()
  data.set("name", "Acme Ltd")
  data.set("taxId", "1234567890")
  data.set("taxIdType", "VKN")
  return data
}

function fakeApi(fail?: unknown) {
  const apply = vi.fn(async () => {
    if (fail) throw fail
    return { ok: true }
  })
  return { api: { account: { company: { apply } } } as unknown as ShopClient, apply }
}

describe("runApplyCompany", () => {
  it("redirects with the applied status on success", async () => {
    const { api, apply } = fakeApi()
    const result = await runApplyCompany(companyForm(), api, context)
    expect(result).toEqual({
      kind: "redirect",
      location: "/account/company?status=applied",
      status: 303,
    })
    expect(apply).toHaveBeenCalledOnce()
  })

  it("rejects an invalid form without calling the API", async () => {
    const { api, apply } = fakeApi()
    const result = await runApplyCompany(new FormData(), api, context)
    expect(result.location).toBe("/account/company?error=invalid")
    expect(apply).not.toHaveBeenCalled()
  })

  it.each([
    [new RpcError("UNAUTHENTICATED"), "/account/sign-in", 302],
    [new RpcError("INVALID_INPUT"), "/account/company?error=invalid", 303],
    [new RpcError("CONFLICT"), "/account/company?error=already_member", 303],
    [new RpcError("FORBIDDEN"), "/account/company?error=unverified", 303],
    [new RpcError("RATE_LIMITED"), "/account/company?error=rate_limited", 303],
    [new RpcError("INTERNAL"), "/account/company?error=request_failed", 303],
    [new Error("network"), "/account/company?error=request_failed", 303],
  ])("maps %s to %s", async (error, location, status) => {
    const { api } = fakeApi(error)
    expect(await runApplyCompany(companyForm(), api, context)).toEqual({
      kind: "redirect",
      location,
      status,
    })
  })
})
