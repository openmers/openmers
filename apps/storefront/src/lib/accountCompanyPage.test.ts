import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { type AccountCompanyContext, handleAccountCompany } from "./accountCompanyPage"

const api = vi.hoisted(() => ({
  account: {
    company: {
      get: vi.fn(),
      apply: vi.fn(),
      approvals: { list: vi.fn(async () => ({ items: [] })), decide: vi.fn(), resume: vi.fn() },
    },
  },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({
    code: "main",
    type: "b2b",
    defaultLang: "en",
    langs: ["en", "tr"],
  }),
}))

function context(
  options: { lang?: string; method?: string; query?: string; formData?: FormData } = {},
): AccountCompanyContext {
  return {
    request: {
      method: options.method ?? "GET",
      headers: new Headers(),
      formData: async () => options.formData ?? new FormData(),
    },
    url: new URL(`https://shop.test/account/company${options.query ?? ""}`),
    params: { lang: options.lang },
    response: { status: 200, headers: new Headers() },
  }
}

function companyForm(): FormData {
  const data = new FormData()
  data.set("name", "Acme Ltd")
  data.set("taxId", "1234567890")
  data.set("taxIdType", "VKN")
  return data
}

beforeEach(() => {
  api.account.company.get.mockReset()
  api.account.company.apply.mockReset()
  api.account.company.get.mockResolvedValue({ companies: [] })
  api.account.company.apply.mockResolvedValue({ ok: true })
})

describe("handleAccountCompany", () => {
  it("answers an order that waits, and opens the checkout of one's own", async () => {
    const post = async (fields: Record<string, string>) => {
      const formData = new FormData()
      for (const [name, value] of Object.entries(fields)) formData.set(name, value)
      const result = await handleAccountCompany(context({ method: "POST", formData }))
      return "response" in result ? result.response.headers.get("location") : null
    }
    const { decide, resume } = api.account.company.approvals
    expect(await post({ action: "reject", id: "cart_1", version: "3", reason: " No " })).toBe(
      "/account/company?status=approval_rejected",
    )
    expect(decide).toHaveBeenCalledWith({ id: "cart_1", version: 3, approve: false, reason: "No" })
    expect(await post({ action: "resume", id: "cart_1", company: "com_1" })).toBe(
      "/checkout?company=com_1",
    )
    resume.mockRejectedValueOnce(new RpcError("NOT_FOUND"))
    expect(await post({ action: "resume", id: "cart_1" })).toBe(
      "/account/company?error=approval_gone",
    )
  })

  it("answers an unknown language with 404 and skips the API", async () => {
    const Astro = context({ lang: "zz" })
    const result = await handleAccountCompany(Astro)
    expect(Astro.response.status).toBe(404)
    expect("view" in result && result.view).toBe("missing")
    expect(api.account.company.get).not.toHaveBeenCalled()
  })

  it("redirects the default language prefix to the prefix-less URL", async () => {
    const Astro = context({ lang: "en", query: "?status=x" })
    const result = await handleAccountCompany(Astro)
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(301)
    expect(result.response.headers.get("location")).toBe("/account/company?status=x")
  })

  it("redirects an unauthenticated visitor to sign-in", async () => {
    api.account.company.get.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const Astro = context({ lang: "tr" })
    const result = await handleAccountCompany(Astro)
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(302)
    expect(result.response.headers.get("location")).toBe(
      "/tr/account/sign-in?next=%2Ftr%2Faccount%2Fcompany",
    )
  })

  it("renders the company view with memberships on GET", async () => {
    api.account.company.get.mockResolvedValueOnce({
      companies: [
        {
          id: "com_1",
          name: "Acme Ltd",
          status: "approved",
          role: "admin",
          paymentTermsDays: 30,
          priceListName: null,
        },
      ],
    })
    const Astro = context({ lang: "tr" })
    const result = await handleAccountCompany(Astro)
    if (!("view" in result) || result.view !== "company") throw new Error("expected company view")
    expect(result.props.companyPath).toBe("/tr/account/company")
    expect(result.props.memberships.map((m) => m.name)).toEqual(["Acme Ltd"])
  })

  it("redirects back with the applied status after a successful POST", async () => {
    const Astro = context({ method: "POST", formData: companyForm() })
    const result = await handleAccountCompany(Astro)
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(303)
    expect(result.response.headers.get("location")).toBe("/account/company?status=applied")
    expect(api.account.company.apply).toHaveBeenCalledWith({
      name: "Acme Ltd",
      taxId: "1234567890",
      taxIdType: "VKN",
    })
  })

  it("redirects back with the error code when the POST fails", async () => {
    api.account.company.apply.mockRejectedValueOnce(new RpcError("CONFLICT"))
    const Astro = context({ method: "POST", formData: companyForm() })
    const result = await handleAccountCompany(Astro)
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(303)
    expect(result.response.headers.get("location")).toBe("/account/company?error=already_member")

    const invalid = context({ method: "POST" })
    const badResult = await handleAccountCompany(invalid)
    if (!("response" in badResult)) throw new Error("expected redirect")
    expect(badResult.response.headers.get("location")).toBe("/account/company?error=invalid")
  })
})
