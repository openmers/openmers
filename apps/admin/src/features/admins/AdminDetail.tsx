import { Alert, Container, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { AdminAssignments } from "./AdminAssignments"
import { AdminStatus } from "./AdminStatus"
import { AdminTwoStep } from "./AdminTwoStep"
import type { AdminDetail as Detail } from "./adminsForm"

export function AdminDetail({ adminId }: { adminId: string }) {
  const query = useQuery(rpc.admin.admins.get.queryOptions({ input: { publicId: adminId } }))
  usePageTitle(query.data?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return <DetailView key={query.data.publicId} admin={query.data} />
}

function DetailView({ admin }: { admin: Detail }) {
  const { can } = usePermissions()
  const me = useQuery(meQuery())
  const self = me.data?.admin.id === admin.publicId
  const canWrite = can("admins:write")
  const roles = useQuery({
    ...rpc.admin.roles.list.queryOptions(),
    enabled: can("roles:read"),
  })
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: can("channels:read"),
  })

  return (
    <SettingsPage
      title={admin.name}
      hint={admin.email}
      action={<AdminStatus admin={admin} canWrite={canWrite} self={self} />}
    >
      <AdminTwoStep admin={admin} canReset={canWrite && !self} />
      <SettingsSection
        title={m.assignments()}
        hint={self && canWrite ? m.you_cannot_change_your_own_roles_or_status() : null}
      >
        <Container className="flex flex-col gap-3">
          <AdminAssignments
            admin={admin}
            roles={roles.data}
            channels={channels.data}
            canWrite={canWrite}
            self={self}
          />
        </Container>
      </SettingsSection>
    </SettingsPage>
  )
}
