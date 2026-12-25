import { z } from "zod"
import { appIconSchema } from "./appIconSchema"

// The app store: apps other shops may add, each version read and approved in github.com/openmers/apps.

/** Beside an app's own files in the store's repository; it says who made the app and what it is. */
export const LISTING_FILE = "listing.json"

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/
export const catalogKey = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/, "2-40 of a-z, 0-9 and dashes")
/** By language; English is what everyone without their own reads. */
const about = z
  .record(z.string().regex(/^[a-z]{2}$/), z.string().trim().min(20).max(500))
  .refine((texts) => texts.en !== undefined, "needs a text under en")

export const listingSchema = z.strictObject({
  /** GitHub account that may send new versions. */
  publisher: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/),
  source: z.string().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(\/[\w./-]*)?$/),
  version: z.string().regex(VERSION, "like 1.0.0"),
  license: z.string().min(2).max(40),
  about,
  /** Set when shops should stop using it; they are warned with this text. */
  withdrawn: z.string().trim().min(5).max(200).optional(),
})
export type AppListing = z.infer<typeof listingSchema>

export const catalogAppSchema = z.object({
  key: catalogKey,
  name: z.string().min(1).max(60),
  icon: appIconSchema,
  publisher: z.string().max(39),
  source: z.string().max(300).startsWith("https://github.com/"),
  license: z.string().max(40),
  version: z.string().regex(VERSION),
  about,
  permissions: z.array(z.string().max(60)).max(40),
  services: z.array(z.string().max(253)).max(10),
  withdrawn: z.string().max(200).nullable(),
  /** `filesDigest` of exactly the files that were approved. */
  digest: z.string().regex(/^[0-9a-f]{64}$/),
})
export type CatalogApp = z.infer<typeof catalogAppSchema>

export const catalogSchema = z.object({ apps: z.array(catalogAppSchema) })
export const catalogFilesSchema = z.object({ files: z.record(z.string(), z.string()) })

/** One value for a set of files, whatever their order. */
export async function filesDigest(files: Readonly<Record<string, string>>): Promise<string> {
  const sorted = Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))
  const bytes = new TextEncoder().encode(JSON.stringify(sorted))
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

/** 1.10.0 is newer than 1.9.0. */
export function isNewer(version: string, than: string): boolean {
  const [a, b] = [version, than].map((text) => text.split(".").map(Number))
  const at = [0, 1, 2].find((i) => a?.[i] !== b?.[i])
  return at !== undefined && (a?.[at] ?? 0) > (b?.[at] ?? 0)
}
