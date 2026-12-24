import { Alert, Container, Hint, Skeleton, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { SettingsSection, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Settings → Tax → External tax: the channel opt-in, with the server provider state. */
export function ExternalTaxSection() {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.tax.external.get.queryOptions())
  const save = useMutation({
    mutationFn: (enabled: boolean) => rpc.admin.tax.external.update({ enabled }),
    onSuccess: () => {
      toast.success(m.external_tax_setting_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.tax.external.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-16" />
  const { configured, enabled } = query.data
  // Only a server with a tax service has something to switch on.
  if (!configured && !enabled) return null

  return (
    <SettingsSection title={m.external_tax()}>
      <Container className="flex flex-col gap-3">
        <SwitchRow
          label={m.use_external_tax_service()}
          hint={
            configured
              ? m.this_server_has_an_external_tax_provider_configured()
              : m.no_external_tax_provider_is_configured_on_this()
          }
          checked={save.isPending ? save.variables : enabled}
          disabled={!canWrite || !configured || save.isPending}
          onChange={(next) => save.mutate(next)}
        />
        {configured ? null : (
          <Hint variant="error">{m.turning_this_on_has_no_effect_until_a()}</Hint>
        )}
      </Container>
    </SettingsSection>
  )
}
