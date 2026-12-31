import { Alert, Container, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { SettingsPage, SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Settings → Favourites: the store-wide on/off flag of the favourites built-in app. */
export function WishlistSettingsPage() {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.wishlist.settings.get.queryOptions())
  const save = useMutation({
    mutationFn: (enabled: boolean) => rpc.admin.wishlist.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.favourites_setting_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.wishlist.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-32" />

  return (
    <SettingsPage title={m.favourites()}>
      <Container>
        <SwitchRow
          label={m.enable_favourites()}
          hint={m.lets_signed_in_customers_save_products_from_the()}
          checked={save.isPending ? save.variables : query.data.enabled}
          disabled={!canWrite || save.isPending}
          onChange={(enabled) => save.mutate(enabled)}
        />
      </Container>
    </SettingsPage>
  )
}
