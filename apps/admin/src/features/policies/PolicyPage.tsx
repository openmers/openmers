import { Alert, Container, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePageTitle } from "../shell/usePageTitle"
import { PolicyForm } from "./PolicyForm"
import type { POLICIES } from "./policyRoles"

type Props = { kind: (typeof POLICIES)[number] }

/** One written policy. */
export function PolicyPage({ kind }: Props) {
  usePageTitle(kind.label)
  return (
    <SettingsPage wide title={kind.label} hint={kind.hint}>
      <Container>
        <PolicyLoader kind={kind} />
      </Container>
    </SettingsPage>
  )
}

function PolicyLoader({ kind }: Props) {
  const { role } = kind
  const policies = useQuery(rpc.admin.pages.policies.list.queryOptions())
  const templates = useQuery(rpc.admin.pages.legalTemplates.queryOptions())
  const policy = policies.data?.items.find((item) => item.role === role)
  const pageId = policy?.page?.publicId
  const page = useQuery({
    ...rpc.admin.pages.get.queryOptions({ input: { publicId: pageId ?? "" } }),
    enabled: pageId !== undefined,
  })
  const error = policies.error ?? templates.error ?? page.error
  if (error) {
    return <Alert variant="error">{toApiError(error).message}</Alert>
  }
  if (!policies.data || !templates.data || (pageId && !page.data)) {
    return <SkeletonCard className="h-96" />
  }
  return (
    <PolicyForm
      kind={kind}
      automated={policy?.automated ?? false}
      page={(pageId && page.data) || null}
      templates={templates.data.filter((item) => item.role === role)}
    />
  )
}
