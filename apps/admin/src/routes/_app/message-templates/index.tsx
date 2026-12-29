import { createFileRoute } from "@tanstack/react-router"
import { TemplatesPage } from "../../../features/messages/TemplatesPage"

export const Route = createFileRoute("/_app/message-templates/")({ component: TemplatesPage })
