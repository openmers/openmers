import { Alert, Skeleton, Text } from "@openmers/ui"
import {
  Building2,
  FileText,
  Inbox,
  Layers,
  Newspaper,
  Package,
  Tags,
  Users,
} from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import type { ComponentProps } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { ENTITIES, entityLabel, type RecordEntity } from "./fieldTypes"

const ICONS: Record<RecordEntity, ComponentProps<typeof LinkRow>["icon"]> = {
  product: Package,
  variant: Tags,
  collection: Layers,
  customer: Users,
  order: Inbox,
  company: Building2,
  page: FileText,
  post: Newspaper,
}

/** Settings → Custom fields: how many own fields each kind of record has; a row opens them. */
export function CustomFieldsPage() {
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const { items } = query.data
  return (
    <SettingsPage title={m.custom_fields()} hint={m.add_your_own_details_to_records_such_as()}>
      <LinkRows label={m.custom_fields()}>
        {ENTITIES.map((entity) => (
          <LinkRow
            key={entity}
            link={{ to: "/settings/custom-fields/$entity", params: { entity } }}
            icon={ICONS[entity]}
            title={entityLabel[entity]}
            end={
              <Text size="small" className="tabular-nums">
                {items.filter((field) => field.entity === entity).length}
              </Text>
            }
          />
        ))}
      </LinkRows>
    </SettingsPage>
  )
}
