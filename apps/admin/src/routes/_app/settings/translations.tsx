import { createFileRoute } from "@tanstack/react-router"
import { ShopTextsPage } from "../../../features/shopTexts/ShopTextsPage"

export const Route = createFileRoute("/_app/settings/translations")({
  validateSearch: (search: Record<string, unknown>): { lang?: string } =>
    typeof search.lang === "string" ? { lang: search.lang } : {},
  component: function Translations() {
    const { lang } = Route.useSearch()
    return <ShopTextsPage key={lang} lang={lang} />
  },
})
