import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  type AccountAddressesContext,
  handleAccountAddress,
  handleAccountAddresses,
} from "./accountAddressesPage"

const api = vi.hoisted(() => ({
  account: {
    addresses: { list: vi.fn(), create: vi.fn(), delete: vi.fn(), update: vi.fn() },
  },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({ code: "main", defaultLang: "en", langs: ["en", "tr"] }),
}))

const address = {
  id: "adr_1",
  label: "Home",
  firstName: "Ada",
  lastName: null,
  company: null,
  addressLine1: "Main St 1",
  addressLine2: null,
  city: "Izmir",
  region: null,
  district: null,
  postalCode: "35000",
  country: "TR",
  phone: null,
  taxId: null,
  taxIdType: null,
  isDefaultShipping: true,
  isDefaultBilling: false,
}

function context(
  options: {
    lang?: string
    id?: string
    method?: string
    query?: string
    formData?: FormData
  } = {},
): AccountAddressesContext {
  return {
    request: {
      method: options.method ?? "GET",
      headers: new Headers(),
      formData: async () => options.formData ?? new FormData(),
    },
    url: new URL(`https://shop.test/account/addresses${options.query ?? ""}`),
    params: { lang: options.lang, id: options.id },
    response: { status: 200, headers: new Headers() },
  }
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  api.account.addresses.list.mockResolvedValue({ version: 3, items: [address] })
  api.account.addresses.create.mockResolvedValue({})
  api.account.addresses.update.mockResolvedValue({})
})

describe("handleAccountAddresses", () => {
  it("guards the language: 404 for unknown, 301/308 for the default prefix", async () => {
    const unknown = context({ lang: "zz" })
    expect(await handleAccountAddresses(unknown)).toMatchObject({ view: "missing" })
    expect(unknown.response.status).toBe(404)
    expect(unknown.response.headers.get("x-robots-tag")).toBe("noindex")

    const get = await handleAccountAddresses(context({ lang: "en", query: "?status=created" }))
    if (!("response" in get)) throw new Error("expected redirect")
    expect(get.response.status).toBe(301)
    expect(get.response.headers.get("location")).toBe("/account/addresses?status=created")
    const post = await handleAccountAddresses(context({ lang: "en", method: "POST" }))
    if (!("response" in post)) throw new Error("expected redirect")
    expect(post.response.status).toBe(308)
  })

  it("renders the list with rows and the status notice", async () => {
    const result = await handleAccountAddresses(context({ lang: "tr", query: "?status=created" }))
    if (!("view" in result) || result.view !== "list") throw new Error("expected list")
    expect(result.props.version).toBe(3)
    expect(result.props.rows.map((row) => row.editPath)).toEqual(["/tr/account/addresses/adr_1"])
    expect(result.props.statusMessage).toBe("Address added.")
    expect(result.props.errorMessage).toBeNull()
  })

  it("redirects after a successful create", async () => {
    const data = form({
      action: "create",
      version: "3",
      addressLine1: "A",
      city: "B",
      country: "tr",
    })
    const result = await handleAccountAddresses(context({ method: "POST", formData: data }))
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(303)
    expect(result.response.headers.get("location")).toBe("/account/addresses?status=created")
  })

  it("re-renders an invalid POST with the submitted values instead of redirecting", async () => {
    const data = form({ action: "create", version: "3", addressLine1: "Kept", city: "" })
    const result = await handleAccountAddresses(context({ method: "POST", formData: data }))
    if (!("view" in result) || result.view !== "list") throw new Error("expected list")
    expect(result.props.form.addressLine1).toBe("Kept")
    expect(result.props.statusMessage).toBeNull()
    expect(result.props.errorMessage).toBe("Check the address fields and try again.")
  })

  it("redirects an unauthenticated visitor to sign-in", async () => {
    api.account.addresses.list.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const result = await handleAccountAddresses(context({ lang: "tr" }))
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(302)
    expect(result.response.headers.get("location")).toBe(
      "/tr/account/sign-in?next=%2Ftr%2Faccount%2Faddresses",
    )
  })
})

describe("handleAccountAddress", () => {
  it("prefills the edit form for a known id", async () => {
    const result = await handleAccountAddress(context({ id: "adr_1" }))
    if (!("view" in result) || result.view !== "edit") throw new Error("expected edit")
    expect(result.props.canonicalPath).toBe("/account/addresses/adr_1")
    expect(result.props.form.city).toBe("Izmir")
  })

  it("answers 404 for an unknown id or a NOT_FOUND update", async () => {
    const missing = context({ id: "adr_x" })
    expect(await handleAccountAddress(missing)).toMatchObject({ view: "missing" })
    expect(missing.response.status).toBe(404)

    api.account.addresses.update.mockRejectedValueOnce(new RpcError("NOT_FOUND"))
    const data = form({ version: "3", addressLine1: "A", city: "B", country: "TR" })
    const gone = context({ id: "adr_1", method: "POST", formData: data })
    expect(await handleAccountAddress(gone)).toMatchObject({ view: "missing" })
    expect(gone.response.status).toBe(404)
  })

  it("redirects to the list after an update and re-renders an invalid one", async () => {
    const data = form({ version: "3", addressLine1: "A", city: "B", country: "TR" })
    const ok = await handleAccountAddress(context({ id: "adr_1", method: "POST", formData: data }))
    if (!("response" in ok)) throw new Error("expected redirect")
    expect(ok.response.headers.get("location")).toBe("/account/addresses?status=updated")

    const bad = form({ version: "3", addressLine1: "Typed", city: "B", country: "TUR" })
    const result = await handleAccountAddress(
      context({ id: "adr_1", method: "POST", formData: bad }),
    )
    if (!("view" in result) || result.view !== "edit") throw new Error("expected edit")
    expect(result.props.form.addressLine1).toBe("Typed")
  })
})
