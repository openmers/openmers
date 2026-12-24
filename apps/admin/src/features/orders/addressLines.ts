import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

const regionNames = new Intl.DisplayNames([getLocale()], { type: "region" })

function country(code: string): string {
  try {
    return regionNames.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

/** Address snapshot → printable lines; the snapshot is free-form JSON, so only text is used. */
export function addressLines(address: Record<string, unknown> | null): string[] {
  if (!address) return []
  const get = (key: string) => {
    const value = address[key]
    return typeof value === "string" ? value.trim() : ""
  }
  const join = (...keys: string[]) => keys.map(get).filter(Boolean).join(" ")
  return [
    join("firstName", "lastName"),
    get("company"),
    get("addressLine1"),
    get("addressLine2"),
    get("district"),
    join("postalCode", "city", "region"),
    get("country") && country(get("country")),
    get("phone"),
    get("taxId") && m.tax_id_2({ get: get("taxId") }),
  ].filter(Boolean)
}
