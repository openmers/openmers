import { Alert, Button, Container, SkeletonCard, Text, toast } from "@openmers/ui"
import { Undo2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"

/** Earlier versions of an app; going back opens a draft that is reviewed like any other. */
export function AppVersionsPage({ appKey }: { appKey: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const apps = useQuery(rpc.admin.storeApps.list.queryOptions())
  const versions = useQuery(rpc.admin.storeApps.versions.queryOptions({ input: { key: appKey } }))
  const restore = useMutation({
    mutationFn: (version: number) => rpc.admin.storeApps.drafts.create({ key: appKey, version }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId: id } })
    },
    onError: (error) => toast.error(serverErrorMessage(error)),
  })
  const app = apps.data?.items.find(({ key }) => key === appKey)
  usePageTitle(app?.name)

  const error = apps.error ?? versions.error
  if (error) return <Alert variant="error">{serverErrorMessage(error)}</Alert>
  if (apps.data && !app) return <NotFound />
  if (!app || !versions.data) return <SkeletonCard className="h-48" />
  return (
    <SettingsPage title={app.name}>
      <SettingsSection title={m.versions()} hint={m.going_back_opens_a_draft_with_the_older()}>
        <Container className="py-1">
          <ul className="flex flex-col divide-y">
            {versions.data.items.map(({ number, createdAt }) => (
              <li key={number} className="flex items-center justify-between gap-2 py-3">
                <Text size="small">
                  {m.version_3({ number, createdAt: formatDate(createdAt) })}
                </Text>
                {number === app.currentVersion ? (
                  <Text size="small" className="text-muted-foreground">
                    {m.live()}
                  </Text>
                ) : (
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    disabled={restore.isPending}
                    onClick={() => restore.mutate(number)}
                  >
                    <Undo2 aria-hidden />
                    {m.go_back_to_this()}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Container>
      </SettingsSection>
    </SettingsPage>
  )
}
