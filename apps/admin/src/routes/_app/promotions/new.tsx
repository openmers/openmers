import { createFileRoute } from "@tanstack/react-router"
import { PromotionCreate } from "../../../features/promotions/PromotionCreate"
import { PromotionKindPicker } from "../../../features/promotions/PromotionKindPicker"
import { isPromotionKind, type PromotionKind } from "../../../features/promotions/promotionKinds"

export const Route = createFileRoute("/_app/promotions/new")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { kind?: PromotionKind /** Customer group it is for. */; group?: string } => ({
    ...(isPromotionKind(search.kind) ? { kind: search.kind } : {}),
    ...(typeof search.group === "string" && search.group ? { group: search.group } : {}),
  }),
  component: function NewPromotionRoute() {
    const { kind, group } = Route.useSearch()
    return kind ? (
      <PromotionCreate key={kind} kind={kind} group={group} />
    ) : (
      <PromotionKindPicker group={group} />
    )
  },
})
