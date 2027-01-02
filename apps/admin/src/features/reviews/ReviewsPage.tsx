import { Alert, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { Star } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { EmptyCard, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ReviewQueue } from "./ReviewQueue"

function ReviewsSwitch({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().canGlobal("settings:write")
  const save = useMutation({
    mutationFn: (enabled: boolean) => rpc.admin.reviews.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.reviews_setting_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.reviews.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Container>
      <SwitchRow
        label={m.enable_reviews()}
        hint={
          <>
            {m.lets_signed_in_customers_rate_and_review_products()}
            {canWrite ? null : ` ${m.requires_access_to_all_channels()}`}
          </>
        }
        checked={save.isPending ? save.variables : enabled}
        disabled={!canWrite || save.isPending}
        onChange={(next) => save.mutate(next)}
      />
    </Container>
  )
}

/** Reviews built-in app: the store-wide on/off flag and the product review moderation queue. */
export function ReviewsPage() {
  const canRead = usePermissions().can("settings:read")
  const { data, error } = useQuery({
    ...rpc.admin.reviews.settings.get.queryOptions(),
    enabled: canRead,
  })
  return (
    <div className="flex flex-col gap-4">
      <Heading level="h2">{m.reviews()}</Heading>
      {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
      {data ? <ReviewsSwitch enabled={data.enabled} /> : null}
      {canRead && !data && !error ? (
        <SkeletonCard className="h-24" />
      ) : data?.enabled === false ? (
        <EmptyCard icon={Star} title={m.reviews_are_turned_off_turn_them_on_above()} />
      ) : (
        <ReviewQueue />
      )}
    </div>
  )
}
