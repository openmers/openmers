import { Alert, Badge, buttonVariants, SkeletonCard } from "@openmers/ui"
import { Plus, ShieldCheck } from "@openmers/ui/icons"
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

  const create = can("roles:write") ? (
    <Link
      to="/settings/roles/new"
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.new_role()}
    </Link>
  ) : null
  return (
    <SettingsPage title={m.roles()} action={query.data?.length === 0 ? null : create}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard
          icon={ShieldCheck}
          title={m.no_roles_yet()}
          description={m.create_a_role_to_group_permissions_for_your()}
        >
          {create}
        </EmptyCard>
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
