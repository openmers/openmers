import { Alert, Badge, buttonVariants, Skeleton } from "@openmers/ui"
import { ShieldCheck } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Every role; a store has few, so the list is not paginated. */
export function RolesPage() {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.roles.list.queryOptions())

  return (
    <SettingsPage
      title={m.roles()}
      action={
        can("roles:write") ? (
          <Link
            to="/settings/roles/new"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {m.new_role()}
          </Link>
        ) : null
      }
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard>{m.create_a_role_to_group_permissions_for_your()}</EmptyCard>
      ) : (
        <LinkRows label={m.roles()}>
          {query.data.map((role) => (
            <LinkRow
              key={role.publicId}
              link={{ to: "/settings/roles/$roleId", params: { roleId: role.publicId } }}
              icon={ShieldCheck}
              title={role.name}
              hint={[
                `${m.permissions()}: ${role.isSystem ? m.all() : role.permissions.length}`,
                `${m.admins()}: ${role.assignmentCount}`,
              ].join(" · ")}
              end={role.isSystem ? <Badge>{m.system()}</Badge> : null}
            />
          ))}
        </LinkRows>
      )}
    </SettingsPage>
  )
}
