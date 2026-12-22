import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { type AccountPageContext, handleAccountPage } from "./accountPage"
import type { AccountKind } from "./accountRoutes"

const api = vi.hoisted(() => ({ account: { me: vi.fn(), exportData: vi.fn() } }))
const info = vi.hoisted(() => ({
  code: "main",
  defaultLang: "en",
  langs: ["en", "tr"],
  sendsEmail: true,
}))
const run = vi.hoisted(() => ({ signIn: vi.fn(), reset: vi.fn(), signOut: vi.fn() }))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => info,
}))
vi.mock("./accountSignIn", () => ({ runSignIn: run.signIn }))
vi.mock("./account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./account")>()),
  runReset: run.reset,
  runSignOut: run.signOut,
}))

function context(
  options: { lang?: string; method?: string; query?: string; formData?: FormData } = {},
): AccountPageContext {
  return {
    request: {
      method: options.method ?? "GET",
      headers: new Headers(),
      formData: async () => options.formData ?? new FormData(),
    },
    url: new URL(`https://shop.test/account${options.query ?? ""}`),
    params: { lang: options.lang },
    response: { status: 200, headers: new Headers() },
    redirect: () => new Response(null, { status: 302 }),
  }
}

async function page(kind: AccountKind, options: Parameters<typeof context>[0] = {}) {
  const Astro = context(options)
  return { Astro, result: await handleAccountPage(Astro, kind) }
}

function responseOf(result: Awaited<ReturnType<typeof handleAccountPage>>): Response {
  if (!("response" in result)) throw new Error("expected response")
  return result.response
}

beforeEach(() => {
  vi.clearAllMocks()
  run.signIn.mockResolvedValue("/account")
  run.reset.mockResolvedValue("/account/sign-in?status=password_reset")
  run.signOut.mockResolvedValue("/?status=signed_out")
})

describe("handleAccountPage language guard", () => {
  it("answers an unknown language with 404", async () => {
    const { Astro, result } = await page("signIn", { lang: "zz" })
    expect(Astro.response.status).toBe(404)
    expect(result).toEqual({ view: "missing", lang: "en", defaultLang: "en" })
  })

  it("redirects the default prefix with 301 on GET and 308 on POST, keeping the query", async () => {
    const get = responseOf((await page("signIn", { lang: "en", query: "?a=1" })).result)
    expect(get.status).toBe(301)
    expect(get.headers.get("location")).toBe("/account/sign-in?a=1")
    expect(get.headers.get("referrer-policy")).toBeNull()
    const post = responseOf((await page("reset", { lang: "en", method: "POST" })).result)
    expect(post.status).toBe(308)
    expect(post.headers.get("referrer-policy")).toBe("same-origin")
  })
})

describe("handleAccountPage POST", () => {
  it("dispatches to the kind's action and redirects with 303", async () => {
    const response = responseOf((await page("signIn", { lang: "tr", method: "POST" })).result)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe("/account")
    expect(run.signIn).toHaveBeenCalledWith(expect.any(FormData), api, {
      lang: "tr",
      defaultLang: "en",
    })
  })

  it("copies the query token into a reset form that lacks one", async () => {
    const { result } = await page("reset", { method: "POST", query: "?token=%20abc%20" })
    expect(run.reset.mock.calls[0]?.[0].get("token")).toBe("abc")
    expect(responseOf(result).headers.get("referrer-policy")).toBe("same-origin")
  })

  it("signs out for an unknown overview action", async () => {
    const formData = new FormData()
    formData.set("action", "nope")
    await page("overview", { method: "POST", formData })
    expect(run.signOut).toHaveBeenCalled()
  })

  it("exports data as JSON and falls back to the overview error on failure", async () => {
    const formData = new FormData()
    formData.set("action", "exportData")
    api.account.exportData.mockResolvedValueOnce({ email: "a@b.c" })
    const ok = responseOf((await page("overview", { method: "POST", formData })).result)
    expect(ok.status).toBe(200)
    expect(ok.headers.get("content-disposition")).toContain("my-data.json")
    expect(await ok.json()).toEqual({ email: "a@b.c" })

    api.account.exportData.mockRejectedValueOnce(new Error("down"))
    const failed = responseOf((await page("overview", { method: "POST", formData })).result)
    expect(failed.status).toBe(303)
    expect(failed.headers.get("location")).toBe("/account?error=request_failed")
  })
})

describe("handleAccountPage GET", () => {
  it("renders notices from the query and flags a missing token", async () => {
    const { Astro, result } = await page("verify", { lang: "tr" })
    if (!("view" in result) || result.view !== "account") throw new Error("expected props")
    expect(result.props.errorMessage).toBe("This link is missing its token.")
    expect(result.props.signInPath).toBe("/tr/account/sign-in")
    expect(Astro.response.headers.get("referrer-policy")).toBe("same-origin")
    expect(Astro.response.headers.get("cache-control")).toBe("no-store")

    const signedOut = await page("signIn", { query: "?status=signed_out&error=__proto__" })
    if (!("view" in signedOut.result) || signedOut.result.view !== "account") throw new Error("x")
    expect(signedOut.result.props.statusMessage).toBe("You have been signed out.")
    expect(signedOut.result.props.errorMessage).toBeNull()
  })

  it("closes sign-up and password reset, not sign-in, while the shop cannot send e-mail", async () => {
    info.sendsEmail = false
    const closed = async (kind: AccountKind) => {
      const { result } = await page(kind)
      return "props" in result && result.props.needsEmail
    }
    expect([await closed("signUp"), await closed("forgot"), await closed("signIn")]).toEqual([
      true,
      true,
      false,
    ])
    info.sendsEmail = true
    expect(await closed("signUp")).toBe(false)
  })

  it("redirects an unauthenticated overview visitor to sign-in", async () => {
    api.account.me.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const response = responseOf((await page("overview", { lang: "tr" })).result)
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe("/tr/account/sign-in")
  })

  it("rethrows other overview errors", async () => {
    api.account.me.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(page("overview")).rejects.toThrow()
  })
})
