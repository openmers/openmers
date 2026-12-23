import { unguardCsvCell } from "../../../lib/csvGuard"
import { readCsvRecords } from "../../../lib/csvRecords"

/** Rows of one request; each new customer takes a write of its own. */
export const CUSTOMER_IMPORT_MAX_ROWS = 50

export type CustomerCsvEntry = {
  line: number
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | null
  tags: string[]
  /** `true` only for a clear yes. */
  acceptsMarketing: boolean
  /** `null` when the row has no street. */
  address: Record<string, string> | null
}
type RowError = { line: number; message: string }

/** Header names as other shop systems write them, without case, spaces and "default address". */
const COLUMNS = {
  email: ["email", "emailaddress"],
  firstName: ["firstname"],
  lastName: ["lastname", "surname"],
  phone: ["phone", "phonenumber", "mobile"],
  tags: ["tags"],
  acceptsMarketing: ["acceptsmarketing", "acceptsemailmarketing", "marketing", "newsletter"],
  company: ["company"],
  addressLine1: ["addressline1", "address1", "address"],
  addressLine2: ["addressline2", "address2"],
  city: ["city"],
  region: ["region", "provincecode", "province", "state"],
  district: ["district"],
  postalCode: ["postalcode", "zip", "zipcode"],
  country: ["country", "countrycode"],
} as const
type Column = keyof typeof COLUMNS

const YES = new Set(["yes", "true", "1", "subscribed", "evet"])

const plain = (header: string) =>
  header
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^defaultaddress(?=.)/, "")

/** Free tag text → the letters a tag may have: "VIP Müşteri" becomes `vip-musteri`. */
export function toTag(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_:-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
}

/** Reads customer CSV text; rows without an e-mail keep their line and a reason. */
export function parseCustomerCsv(text: string): {
  entries: CustomerCsvEntry[]
  errors: RowError[]
  dataRows: number
} {
  const { records, errors } = readCsvRecords(text)
  const header = records[0]
  const fail = (message: string, line = 1) => ({ entries: [], errors: [{ line, message }] })
  if (!header)
    return {
      ...(errors[0] ? { entries: [], errors } : fail("header row is required")),
      dataRows: 0,
    }
  const dataRows = records.length - 1
  const names = header.cells.map(plain)
  // a two-letter code wins over a country's name, so every match is kept
  const columns = Object.fromEntries(
    Object.entries(COLUMNS).map(([column, known]) => [
      column,
      known.map((name) => names.indexOf(name)).filter((at) => at >= 0),
    ]),
  ) as Record<Column, number[]>
  if (columns.email.length === 0)
    return { ...fail("missing required column: email", header.line), dataRows }

  const entries: CustomerCsvEntry[] = []
  for (const { line, cells } of records.slice(1)) {
    const all = (column: Column) =>
      columns[column].map((at) => unguardCsvCell((cells[at] ?? "").trim())).filter(Boolean)
    const one = (column: Column) => all(column)[0] ?? null
    const email = one("email")
    if (!email) {
      errors.push({ line, message: "email is empty" })
      continue
    }
    const country = all("country").find((value) => /^[A-Za-z]{2}$/.test(value)) ?? one("country")
    const street = one("addressLine1")
    const parts = {
      firstName: one("firstName"),
      lastName: one("lastName"),
      company: one("company"),
      addressLine1: street,
      addressLine2: one("addressLine2"),
      city: one("city"),
      region: one("region"),
      district: one("district"),
      postalCode: one("postalCode"),
      country: country?.toUpperCase() ?? null,
      phone: one("phone"),
    }
    entries.push({
      line,
      email,
      firstName: parts.firstName,
      lastName: parts.lastName,
      phone: parts.phone,
      tags: [...new Set((one("tags") ?? "").split(/[,;|]/).map(toTag).filter(Boolean))],
      acceptsMarketing: YES.has((one("acceptsMarketing") ?? "").toLowerCase()),
      address: street
        ? (Object.fromEntries(Object.entries(parts).filter(([, value]) => value)) as Record<
            string,
            string
          >)
        : null,
    })
  }
  return { entries, errors, dataRows }
}
