import { DEFAULT_APP_ICON } from "@openmers/contract/appIcon"
import { type CodeResult, type DraftReview, placesOf, textIn } from "@openmers/core"
import type { serviceStates } from "./services"

export function reviewView(
  review: DraftReview,
  problems: string[],
  services: Awaited<ReturnType<typeof serviceStates>>,
  { defaultCurrency: currency, defaultLang }: { defaultCurrency: string; defaultLang: string },
) {
  const langs = [defaultLang, "en"]
  const { draft, manifest } = review
  return {
    id: draft.publicId,
    app: {
      key: draft.app.key,
      name: manifest?.name ?? draft.app.name,
      icon: manifest?.icon ?? DEFAULT_APP_ICON,
    },
    status: draft.status,
    revision: draft.revision,
    liveVersion: draft.app.currentVersion,
    outdated: review.outdated,
    source: draft.source,
    problems,
    files: Object.entries(review.files).map(([name, text]) => ({
      name,
      bytes: new TextEncoder().encode(text).length,
    })),
    changes: review.changes,
    permissions: review.permissions,
    functions: Object.keys(manifest?.functions ?? {}),
    events: manifest?.events ?? [],
    schedules: manifest?.schedules ?? [],
    hasPage: manifest?.page !== undefined,
    buyers: {
      orderInfo: manifest?.buyers.orderInfo ?? false,
      mail: manifest?.buyers.mail ?? false,
      credit: manifest?.buyers.credit ? { ...manifest.buyers.credit, currency } : null,
    },
    services: services.map(({ label, ...service }) => ({
      ...service,
      label: label && textIn(label, langs),
    })),
    sms: manifest?.sms !== undefined,
    storefront: manifest?.storefront
      ? {
          pages: manifest.storefront.pages.map(({ path, title }) => ({
            path,
            title: textIn(title, langs),
          })),
          places: placesOf(manifest),
          product: manifest.storefront.product !== undefined,
          functions: manifest.storefront.functions,
        }
      : null,
    checkout: manifest?.checkout
      ? {
          fields: manifest.checkout.fields.map(({ label, required, place }) => ({
            label: textIn(label, langs),
            required,
            place: place ?? "payment",
          })),
          rule: manifest.checkout.rule ?? null,
          passOnFailure: draft.app.passOnFailure,
        }
      : null,
  }
}

export const resultView = (result: CodeResult) => ({
  ok: result.ok,
  output: result.ok ? result.output : null,
  error: result.ok ? null : result.error,
  message: result.ok ? null : result.message,
  logs: result.logs,
})
