import examples from "../../apps/api/src/admin/storeApps/examples.json" with { type: "json" }
import { type CatalogApp, filesDigest } from "../../packages/contract/src/shared/appCatalog"
import { APP_STORE_URL } from "../../packages/contract/src/shared/appFiles"
import type { Outside } from "../money/support/outside"

const ABOUT = {
  appointments: {
    en: "Sell a service with a time. The buyer picks a free one on the product page.",
    tr: "Saatli hizmet satın. Alıcı ürün sayfasında boş bir saat seçer.",
  },
  "loyalty-points": {
    en: "Customers earn points on completed orders and turn them into store credit.",
    tr: "Müşteriler tamamlanan siparişlerden puan kazanır, puanı mağaza kredisine çevirir.",
  },
  "team-tasks": {
    en: "A shared to-do list for everyone who works in the shop.",
    tr: "Mağazada çalışan herkes için ortak yapılacaklar listesi.",
  },
}

/** Puts an app store with the ready examples into the outside world of a demo shop. */
export function withAppStore(outside: Outside): Outside {
  const answer = async (request: Request): Promise<Response> => {
    if (!request.url.startsWith(APP_STORE_URL)) return outside.answer(request)
    const keys = Object.keys(ABOUT) as (keyof typeof ABOUT)[]
    const asked = keys.find((key) => request.url.includes(`/files/${key}/`))
    if (asked) return Response.json({ files: examples[asked] })
    const apps = keys.map(async (key): Promise<CatalogApp> => {
      const manifest = JSON.parse(examples[key]["app.json"])
      return {
        key,
        name: manifest.name,
        icon: manifest.icon,
        publisher: "openmers",
        source: "https://github.com/openmers/openmers",
        license: "MIT",
        version: "1.0.0",
        about: ABOUT[key],
        permissions: manifest.permissions ?? [],
        services: [],
        withdrawn: null,
        digest: await filesDigest(examples[key]),
      }
    })
    return Response.json({ apps: await Promise.all(apps) })
  }
  return { ...outside, answer }
}
