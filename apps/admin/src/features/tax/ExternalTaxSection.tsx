import { Alert, Button, Heading, Hint, Skeleton, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type ExternalTaxState = { enabled: boolean; configured: boolean }

/** Settings → Tax → External tax: the channel opt-in, with the server provider state. */
export function ExternalTaxSection() {
  const query = useQuery(rpc.admin.tax.external.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="mx-6 h-16" />
  // Only a server with a tax service has something to switch on.
  if (!query.data.configured && !query.data.enabled) return null

  return (
    <div className="flex flex-col gap-2">
      <Heading level="h3">{m.external_tax()}</Heading>
      {/* Keyed by the server copy so a reload restarts the switch from the saved value. */}
      <ExternalTaxForm key={String(query.data.enabled)} state={query.data} />
    </div>
  )
}

function ExternalTaxForm({ state }: { state: ExternalTaxState }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [enabled, setEnabled] = useState(state.enabled)

  const save = useMutation({
    mutationFn: () => rpc.admin.tax.external.update({ enabled }),
    onSuccess: () => {
      toast.success(m.external_tax_setting_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.tax.external.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex max-w-lg flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.use_external_tax_service()}
          checked={enabled}
          disabled={!canWrite || !state.configured || save.isPending}
          onCheckedChange={setEnabled}
        />
        <Text size="small">{m.use_external_tax_service()}</Text>
      </div>
      <Text size="small" className="text-muted-foreground">
        {state.configured
          ? m.this_server_has_an_external_tax_provider_configured()
          : m.no_external_tax_provider_is_configured_on_this()}
      </Text>
      {!state.configured ? (
        <Hint variant="error">{m.turning_this_on_has_no_effect_until_a()}</Hint>
      ) : null}
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={!state.configured || enabled === state.enabled}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
