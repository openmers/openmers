import { Alert, Badge, buttonVariants, SkeletonCard, StatusBadge } from "@openmers/ui"
import { UserCog, UserPlus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { assignmentsLabel, statusColor, statusLabel } from "./adminsForm"

/** Every admin; a store has few, so the list is not paginated. */
export function AdminsPage() {
  const { can } = usePermissions()
  const query = useQuery(rpc.admin.admins.list.queryOptions())
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })

  return (
    <SettingsPage
      title={m.admins()}
      action={
        can("admins:write") ? (
          <Link
            to="/settings/admins/invite"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            <UserPlus aria-hidden />
            {m.invite_admin()}
          </Link>
        ) : null
      }
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard
          icon={UserCog}
          title={m.no_admins_yet()}
          description={m.invite_a_teammate_to_manage_the_store()}
        />
      ) : (
        <LinkRows label={m.admins()}>
          {query.data.map((admin) => (
            <LinkRow
              key={admin.publicId}
              link={{ to: "/settings/admins/$adminId", params: { adminId: admin.publicId } }}
              icon={UserCog}
              title={admin.name}
              hint={
                <>
                  {admin.email} · <span>{assignmentsLabel(admin.assignments, channels.data)}</span>
                </>
              }
              end={
                <>
                  {admin.twoFactor ? <Badge>{m.two_step_sign_in()}</Badge> : null}
                  <StatusBadge color={statusColor(admin.status)}>
                    {statusLabel(admin.status)}
                  </StatusBadge>
                </>
              }
            />
          ))}
        </LinkRows>
      )}
    </SettingsPage>
  )
}
