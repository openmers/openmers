import { createFileRoute } from "@tanstack/react-router"
import { CustomFieldsPage } from "../../../../features/customFields/CustomFieldsPage"

export const Route = createFileRoute("/_app/settings/custom-fields/")({
  component: CustomFieldsPage,
})
