import { Alert, Button, Container, Heading, SkeletonCard, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ReviewQueue } from "./ReviewQueue"

function ReviewsSettings() {
  const { can } = usePermissions()
  const canRead = can("settings:read")
  const query = useQuery({
    ...rpc.admin.reviews.settings.get.queryOptions(),
    enabled: canRead,
  })

  if (!canRead) return null
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />

  return (
    <Container className="flex flex-col gap-3">
      {/* Keyed by the saved value so a reload restarts the switch from the server copy. */}
      <ReviewsSettingsForm key={String(query.data.enabled)} enabled={query.data.enabled} />
    </Container>
  )
}

function ReviewsSettingsForm({ enabled: saved }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const { canGlobal } = usePermissions()
  const canWrite = canGlobal("settings:write")
  const [enabled, setEnabled] = useState(saved)

  const save = useMutation({
    mutationFn: () => rpc.admin.reviews.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.reviews_setting_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.reviews.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.enable_reviews()}
          checked={enabled}
          disabled={!canWrite || save.isPending}
          onCheckedChange={setEnabled}
        />
        <Text size="small">{m.enable_reviews()}</Text>
      </div>
      {canWrite ? null : (
        <Text size="small" className="text-muted-foreground">
          {m.requires_access_to_all_channels()}
        </Text>
      )}
      <Text size="small" className="text-muted-foreground">
        {m.lets_signed_in_customers_rate_and_review_products()}
      </Text>
      {canWrite ? (
        <div className="flex justify-end">
          <Button
            type="button"
            isLoading={save.isPending}
            disabled={enabled === saved}
            onClick={() => save.mutate()}
          >
            {m.save()}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** Reviews built-in app: the store-wide on/off flag and the product review moderation queue. */
export function ReviewsPage() {
  return (
    <div className="flex flex-col gap-4">
      <Heading level="h2">{m.reviews()}</Heading>
      <ReviewsSettings />
      <ReviewQueue />
    </div>
  )
}
