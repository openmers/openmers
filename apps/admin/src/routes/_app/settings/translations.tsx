import { createFileRoute } from "@tanstack/react-router"
import { ShopTextsPage } from "../../../features/shopTexts/ShopTextsPage"

export const Route = createFileRoute("/_app/settings/translations")({
  component: ShopTextsPage,
})
