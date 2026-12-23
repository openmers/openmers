import { createFileRoute } from "@tanstack/react-router"
import { ContentTypesPage } from "../../../features/content/ContentTypesPage"

export const Route = createFileRoute("/_app/content/")({ component: ContentTypesPage })
