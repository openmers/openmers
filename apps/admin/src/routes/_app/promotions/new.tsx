import { createFileRoute } from "@tanstack/react-router"
import { PromotionCreate } from "../../../features/promotions/PromotionCreate"
import { PromotionKindPicker } from "../../../features/promotions/PromotionKindPicker"
import { isPromotionKind, type PromotionKind } from "../../../features/promotions/promotionKinds"

export const Route = createFileRoute("/_app/promotions/new")({
  validateSearch: (search: Record<string, unknown>): { kind?: PromotionKind } =>
    isPromotionKind(search.kind) ? { kind: search.kind } : {},
  component: function NewPromotionRoute() {
    const { kind } = Route.useSearch()
    return kind ? <PromotionCreate key={kind} kind={kind} /> : <PromotionKindPicker />
  },
})
