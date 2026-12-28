import { storeApps, storeAppVersions } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { type CheckoutField, MAX_FIELD_LENGTH, textIn } from "./checkoutManifest"
import type { StoreAppManifest } from "./manifest"

export type CheckoutApp = {
  key: string
  fields: CheckoutField[]
  rule: string | null
  /** The person who applied the app chose to let orders through when the rule gives no answer. */
  passOnFailure: boolean
}

/** A field the buyer filled in, as the order keeps it. */
export type CheckoutAnswer = {
  app: string
  key: string
  label: string
  value: string
  /** What people read instead of `value`: the name of a choice, a tick for a box. */
  text?: string
}

/** Live apps that add something to the checkout, oldest first. */
export async function listCheckoutApps(p: Pick<Platform, "db">): Promise<CheckoutApp[]> {
  const rows = await p.db
    .select({
      key: storeApps.key,
      passOnFailure: storeApps.passOnFailure,
      manifest: storeAppVersions.manifest,
    })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .where(
      and(
        eq(storeApps.enabled, true),
        sql`json_extract(${storeAppVersions.manifest}, '$.checkout') IS NOT NULL`,
      ),
    )
    .orderBy(asc(storeApps.id))
  return rows.map(({ key, passOnFailure, manifest }) => {
    const { checkout } = manifest as StoreAppManifest
    return { key, passOnFailure, fields: checkout?.fields ?? [], rule: checkout?.rule ?? null }
  })
}

/** The form fields of all apps; `id` names a field in the form and in the order's input. */
export const checkoutFormFields = (apps: readonly CheckoutApp[], langs: readonly string[]) =>
  apps.flatMap((app) =>
    app.fields.map((field) => ({
      id: `${app.key}.${field.key}`,
      label: textIn(field.label, langs),
      type: field.type,
      required: field.required,
      // versions applied before there were places do not have one
      place: field.place ?? "payment",
      options: field.options.map(({ value, label }) => ({ value, label: textIn(label, langs) })),
    })),
  )

/**
 * Reads what the buyer sent. `refused` is the first field that is missing or not one of its choices;
 * names no app knows (an app paused meanwhile) are dropped.
 */
export function readCheckoutAnswers(
  apps: readonly CheckoutApp[],
  sent: Readonly<Record<string, string>>,
  langs: readonly string[],
): { answers: CheckoutAnswer[]; refused: string | null } {
  const answers: CheckoutAnswer[] = []
  for (const app of apps) {
    for (const field of app.fields) {
      const id = `${app.key}.${field.key}`
      const value = Object.hasOwn(sent, id) ? (sent[id] ?? "").trim() : ""
      const option = field.options.find((option) => option.value === value)
      const unknown = field.type === "choice" && !option
      const wrong = value === "" ? field.required : unknown || value.length > MAX_FIELD_LENGTH
      if (wrong) return { answers, refused: id }
      if (value === "") continue
      const text = option ? textIn(option.label, langs) : field.type === "checkbox" ? "✓" : null
      const label = textIn(field.label, langs)
      answers.push({ app: app.key, key: field.key, label, value, ...(text ? { text } : {}) })
    }
  }
  return { answers, refused: null }
}
