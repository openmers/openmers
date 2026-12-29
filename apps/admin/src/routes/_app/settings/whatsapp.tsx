import { createFileRoute } from "@tanstack/react-router"
import { WhatsappPage } from "../../../features/whatsapp/WhatsappPage"

export const Route = createFileRoute("/_app/settings/whatsapp")({
  component: WhatsappPage,
})
