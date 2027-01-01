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
  | "order"
  // an entry of this content type
  | `cty_${string}`
/** `image` is missing for kinds that have no picture, null for a record without one. */
export type NamedRecord = { id: string; name: string; image?: string | null }
export type VariantRecord = NamedRecord & { sku: string; title: string }

const LIMIT = 8
const countryNames = new Intl.DisplayNames([getLocale()], { type: "region" })
export const countryName = (code: string) => countryNames.of(code) ?? code
const isContentType = (type: RecordType): type is `cty_${string}` => type.startsWith("cty_")

async function customerGroups(): Promise<NamedRecord[]> {
  const [manual, smart] = await Promise.all([
    rpc.admin.customers.groups.list(),
    rpc.admin.customers.groups.smartList(),
  ])
  return [...manual.items, ...smart.items].map((row) => ({ id: row.id, name: row.name }))
}

/** Variants by product name, SKU or public id; none for an empty text. */
export async function searchVariants(q: string): Promise<VariantRecord[]> {
  if (!q) return []
  return (await rpc.admin.orders.searchVariants({ limit: LIMIT, q })).items.map((row) => ({
    id: row.publicId,
    name: [row.productName, row.variantName, row.sku].filter(Boolean).join(" · "),
    title: [row.productName, row.variantName].filter(Boolean).join(" · "),
    sku: row.sku,
    image: row.thumbnailUrl,
  }))
}

const countries = (): NamedRecord[] =>
  COUNTRY_CODES.map((code) => ({ id: code, name: countryName(code) }))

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
  if (type === "order") {
    return (await rpc.admin.orders.list(input)).items.map((row) => ({
      id: row.id,
      name: row.number,
    }))
  }
  if (type === "company") {
    return (await rpc.admin.companies.list(input)).items.map((row) => ({
      id: row.id,
      name: row.name,
    }))
  }
  if (type === "variant") return searchVariants(text.trim())
  if (type === "collection") {
    return (await rpc.admin.collections.list(input)).items.map((row) => ({
      id: row.publicId,
      name: row.name,
    }))
  }
  if (type === "product") {
    return (await rpc.admin.products.list(input)).items.map((row) => ({
      id: row.publicId,
      name: row.name,
      image: row.thumbnailUrl ?? null,
    }))
  }
  const list = type === "page" ? rpc.admin.pages.list : rpc.admin.posts.list
  return (await list(input)).items.map((row) => ({ id: row.publicId, name: row.title }))
}

/** Name of a stored choice; `undefined` when it has none to show. */
async function recordName(
  type: Exclude<RecordType, "variant">,
  publicId: string,
  languages: readonly string[],
): Promise<string | undefined> {
  if (type === "customer group") {
    return (await customerGroups()).find((row) => row.id === publicId)?.name
  }
  if (type === "country") return countryName(publicId)
  if (type === "customer") {
    return customerName((await rpc.admin.customers.get({ id: publicId })).customer)
  }
  if (type === "order") return (await rpc.admin.orders.get({ id: publicId })).order.number
  if (isContentType(type)) {
    return (await rpc.admin.contentEntries.get({ id: publicId })).item.name
  }
  if (type === "company") return (await rpc.admin.companies.get({ id: publicId })).company.name
  if (type === "collection" || type === "product") {
    const get = type === "collection" ? rpc.admin.collections.get : rpc.admin.products.get
    return mainTranslation((await get({ publicId })).translations, languages)?.name
  }
  const get = type === "page" ? rpc.admin.pages.get : rpc.admin.posts.get
  return mainTranslation((await get({ publicId })).translations, languages)?.title
}

/** The first picture of a product; none when it cannot be read, its name still shows. */
async function productImage(publicId: string): Promise<string | null> {
  const media = await rpc.admin.products.media.get({ publicId }).catch(() => null)
  return media?.images.find((item) => !item.video)?.image.url ?? null
}

/** A stored choice as the pickers show it; a deleted or unnamed one goes by its id. */
export async function readRecord(
  type: RecordType,
  publicId: string,
  languages: readonly string[],
): Promise<NamedRecord> {
  if (type === "variant") {
    return (await searchVariants(publicId))[0] ?? { id: publicId, name: publicId }
  }
  const [name, image] = await Promise.all([
    recordName(type, publicId, languages),
    type === "product" ? productImage(publicId) : undefined,
  ])
  return { id: publicId, name: name ?? publicId, image }
}
