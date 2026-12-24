import type { ContractClient, contract } from "@openmers/contract"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>
export type RedirectListItem = Awaited<
  ReturnType<Client["admin"]["redirects"]["list"]>
>["items"][number]
export type RedirectCreateInput = Parameters<Client["admin"]["redirects"]["create"]>[0]
export type RedirectImportInput = Parameters<Client["admin"]["redirects"]["import"]>[0]

export type RedirectStatus = 301 | 302
export type RedirectFormValues = { fromPath: string; toPath: string; status: RedirectStatus }

export function emptyRedirect(): RedirectFormValues {
  return { fromPath: "", toPath: "", status: 301 }
}

/** Mirrors the contract's basic path shape; the API still normalizes and validates. */
export function validateRedirect(values: RedirectFormValues): string | null {
  const from = values.fromPath.trim()
  const to = values.toPath.trim()
  if (from === "" || to === "") return m.both_paths_are_required()
  if (!from.startsWith("/") || !to.startsWith("/")) return m.paths_must_start_with()
  if (from === to) return m.source_and_target_cannot_be_the_same_path()
  if (from.length > 500 || to.length > 500) return m.paths_must_be_at_most_500_characters()
  return null
}

export function toCreateInput(values: RedirectFormValues): RedirectCreateInput {
  return {
    fromPath: values.fromPath.trim(),
    toPath: values.toPath.trim(),
    status: values.status,
  }
}

/** One `from to` pair per line; blank lines and `#` comments are ignored. */
export function parseImport(text: string): RedirectImportInput {
  const items = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [fromPath = "", toPath = ""] = line.split(/\s+/)
      return { fromPath, toPath }
    })
  return { items }
}

/** Matches REDIRECT_IMPORT_MAX in @openmers/core, which the admin cannot import. */
const IMPORT_PART = 250

/** Imports any number of lines in server-sized parts; a row that exists already is skipped. */
export async function importRedirectLines(text: string) {
  const { items } = parseImport(text)
  const total = { created: 0, skipped: 0 }
  for (let at = 0; at < items.length; at += IMPORT_PART) {
    const part = await rpc.admin.redirects.import({ items: items.slice(at, at + IMPORT_PART) })
    total.created += part.created
    total.skipped += part.skipped
  }
  return total
}
