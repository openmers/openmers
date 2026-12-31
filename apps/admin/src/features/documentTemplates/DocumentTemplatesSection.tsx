import {
  Alert,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  SkeletonCard,
} from "@openmers/ui"
import { ChevronDown } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { BUILT_IN_NAMES, templateName } from "./templateNames"

/** What the shop prints for its orders; a new one starts empty or from a built-in one. */
export function DocumentTemplatesSection() {
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.documents.templates.list.queryOptions({ input: {} }),
    enabled: can("orders:read"),
  })
  if (!can("orders:read")) return null
  return (
    <SettingsSection
      title={m.documents()}
      hint={m.documents_hint()}
      action={can("settings:write") ? <CreateMenu /> : null}
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-48" />
      ) : (
        <LinkRows label={m.documents()}>
          {query.data.items.map((item) => (
            <LinkRow
              key={item.id}
              link={{
                to: "/settings/shipping/documents/$documentId",
                params: { documentId: item.id },
              }}
              title={templateName(item)}
              hint={item.updatedAt ? m.changed_on({ date: formatDate(item.updatedAt) }) : undefined}
            />
          ))}
        </LinkRows>
      )}
    </SettingsSection>
  )
}

function CreateMenu() {
  const starts = (["packing_slip", "order_summary", "delivery_note"] as const).map((kind) => ({
    from: kind,
    label: BUILT_IN_NAMES[kind],
  }))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="small" variant="secondary">
          {m.create_document()}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {starts.map(({ from, label }) => (
          <DropdownMenuItem key={from} asChild>
            <Link to="/settings/shipping/documents/new" search={{ from }}>
              {label}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings/shipping/documents/new">{m.blank_document()}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
