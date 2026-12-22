import { z } from "zod"
import { CORE_PERMISSIONS } from "../auth"
import { StoreAppError } from "./types"

export const MANIFEST_FILE = "app.json"

/** What decides who may do what stays with people, whatever an app asks for. */
const NEVER = /^(admins|roles|apiKeys|secrets|apps|audit|agent|outbox|approvals):/
export const APP_PERMISSIONS = CORE_PERMISSIONS.filter((permission) => !NEVER.test(permission))

const slug = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, "use a-z, 0-9 and dashes")
export const FILE_NAME = /^(?!.*\.\.)[a-z0-9_-][a-zA-Z0-9_./-]{0,99}$/

const manifestSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).default(""),
  /** What the functions may do in the shop. */
  permissions: z
    .array(z.enum(APP_PERMISSIONS as [string, ...string[]]))
    .max(40)
    .default([]),
  /** Kinds of records the app keeps, e.g. `note`. */
  records: z.array(slug).max(30).default([]),
  /** Function name → file whose default export runs. */
  functions: z.record(slug, z.strictObject({ file: z.string().regex(FILE_NAME) })).default({}),
})

export type StoreAppManifest = z.infer<typeof manifestSchema>

/** Reads `app.json`; the message names the place, so an agent can repair its own mistake. */
export function parseManifest(text: string, files: readonly string[]): StoreAppManifest {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE} is not valid JSON`)
  }
  const parsed = manifestSchema.safeParse(json)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue?.path.join(".") || "(root)"
    throw new StoreAppError("INVALID_INPUT", `${MANIFEST_FILE} at ${path}: ${issue?.message}`)
  }
  for (const [name, { file }] of Object.entries(parsed.data.functions)) {
    if (!files.includes(file)) {
      throw new StoreAppError("INVALID_INPUT", `function ${name}: no file ${file}`)
    }
  }
  return parsed.data
}
