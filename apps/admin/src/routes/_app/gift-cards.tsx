import { createFileRoute } from "@tanstack/react-router"
import { GiftCardsPage } from "../../features/giftCards/GiftCardsPage"

export const Route = createFileRoute("/_app/gift-cards")({ component: GiftCardsPage })
