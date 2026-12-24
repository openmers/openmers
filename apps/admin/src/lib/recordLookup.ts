import { COUNTRY_CODES } from "@openmers/contract/countries"
import { getLocale } from "../paraglide/runtime.js"
import { rpc } from "./api"
import { mainTranslation } from "./languages"

/** Records an admin form can point at; found and shown by name, stored by public id. */
export type RecordType =
  | "collection"
  | "product"
  | "variant"
  | "page"
  | "post"
  | "customer"
  | "customer group"
  | "country"
  | "company"
  // an entry of this content type
  | `cty_${string}`
export type NamedRecord = { id: string; name: string }

const LIMIT = 6
const countryNames = new Intl.DisplayNames([getLocale()], { type: "region" })
const isContentType = (type: RecordType): type is `cty_${string}` => type.startsWith("cty_")

async function customerGroups(): Promise<NamedRecord[]> {
  const [manual, smart] = await Promise.all([
    rpc.admin.customers.groups.list(),
    rpc.admin.customers.groups.smartList(),
  ])
  return [...manual.items, ...smart.items].map((row) => ({ id: row.id, name: row.name }))
}

async function variants(q: string): Promise<NamedRecord[]> {
  return (await rpc.admin.orders.searchVariants({ limit: LIMIT, q })).items.map((row) => ({
    id: row.publicId,
    name: [row.productName, row.variantName, row.sku].filter(Boolean).join(" · "),
  }))
}

const countries = (): NamedRecord[] =>
  COUNTRY_CODES.map((code) => ({ id: code, name: countryNames.of(code) ?? code }))

function customerName(row: { firstName: string | null; lastName: string | null; email: string }) {
  const name = [row.firstName, row.lastName].filter(Boolean).join(" ")
  return name ? `${name} · ${row.email}` : row.email
}

/** The first records whose name matches; the latest ones for an empty text. */
export async function searchRecords(type: RecordType, text: string): Promise<NamedRecord[]> {
  const q = text.trim() || undefined
  const input = { limit: LIMIT, q }
  if (type === "customer group" || type === "country") {
    const wanted = (q ?? "").toLocaleLowerCase()
    const all = type === "country" ? countries() : await customerGroups()
    return all.filter((row) => row.name.toLocaleLowerCase().includes(wanted)).slice(0, LIMIT)
  }
  if (isContentType(type)) {
    return (await rpc.admin.contentEntries.list({ typeId: type, ...input })).items
  }
  if (type === "customer") {
    return (await rpc.admin.customers.list(input)).items.map((row) => ({
      id: row.id,
      name: customerName(row),
    }))
  }
  if (type === "company") {
    return (await rpc.admin.companies.list(input)).items.map((row) => ({
      id: row.id,
      name: row.name,
    }))
  }
  if (type === "variant") {
    if (!q) return []
    return variants(q)
  }
  if (type === "collection" || type === "product") {
    const list = type === "collection" ? rpc.admin.collections.list : rpc.admin.products.list
    return (await list(input)).items.map((row) => ({ id: row.publicId, name: row.name }))
  }
  const list = type === "page" ? rpc.admin.pages.list : rpc.admin.posts.list
  return (await list(input)).items.map((row) => ({ id: row.publicId, name: row.title }))
}

/** Name of a stored choice; `undefined` when it has none to show. */
export async function recordName(
  type: RecordType,
  publicId: string,
  languages: readonly string[],
): Promise<string | undefined> {
  if (type === "customer group") {
    return (await customerGroups()).find((row) => row.id === publicId)?.name
  }
  if (type === "country") return countryNames.of(publicId)
  if (type === "customer") {
    return customerName((await rpc.admin.customers.get({ id: publicId })).customer)
  }
  if (isContentType(type)) {
    return (await rpc.admin.contentEntries.get({ id: publicId })).item.name
  }
  if (type === "company") return (await rpc.admin.companies.get({ id: publicId })).company.name
  if (type === "variant") return (await variants(publicId))[0]?.name
  if (type === "collection" || type === "product") {
    const get = type === "collection" ? rpc.admin.collections.get : rpc.admin.products.get
    return mainTranslation((await get({ publicId })).translations, languages)?.name
  }
  const get = type === "page" ? rpc.admin.pages.get : rpc.admin.posts.get
  return mainTranslation((await get({ publicId })).translations, languages)?.title
}
