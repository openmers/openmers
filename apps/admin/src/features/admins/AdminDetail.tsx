import { Alert, Container, Heading, Hint, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { PageColumns } from "../shell/PageColumns"
import { usePageTitle } from "../shell/usePageTitle"
import { AdminAssignments } from "./AdminAssignments"
import { AdminStatus } from "./AdminStatus"
import { AdminTwoStep } from "./AdminTwoStep"
import type { AdminDetail as Detail } from "./adminsForm"

export function AdminDetail({ adminId }: { adminId: string }) {
  const query = useQuery(rpc.admin.admins.get.queryOptions({ input: { publicId: adminId } }))
  usePageTitle(query.data?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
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
    <PageColumns
      main={
        <>
          <Container className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <Heading level="h1">{admin.name}</Heading>
              <Text size="small" className="text-muted-foreground">
                {admin.email}
              </Text>
            </div>
            <AdminStatus admin={admin} canWrite={canWrite} self={self} />
          </Container>

          <AdminTwoStep admin={admin} canReset={canWrite && !self} />

          {self && canWrite ? (
            <Container>
              <Hint>{m.you_cannot_change_your_own_roles_or_status()}</Hint>
            </Container>
          ) : null}
        </>
      }
      aside={
        <Container className="flex flex-col gap-3">
          <Heading level="h3">{m.assignments()}</Heading>
          <AdminAssignments
            admin={admin}
            roles={roles.data}
            channels={channels.data}
            canWrite={canWrite}
            self={self}
          />
        </Container>
      }
    />
  )
}
