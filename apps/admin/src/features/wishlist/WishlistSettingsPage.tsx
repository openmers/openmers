import { Alert, Button, Container, Heading, Skeleton, Switch, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Settings → Favourites: the store-wide on/off flag of the favourites built-in app. */
export function WishlistSettingsPage() {
  const query = useQuery(rpc.admin.wishlist.settings.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.favourites()}</Heading>
      {/* Keyed by the saved value so a reload restarts the switch from the server copy. */}
      <WishlistSettingsForm key={String(query.data.enabled)} enabled={query.data.enabled} />
    </Container>
  )
}

function WishlistSettingsForm({ enabled: saved }: { enabled: boolean }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [enabled, setEnabled] = useState(saved)

  const save = useMutation({
    mutationFn: () => rpc.admin.wishlist.settings.update({ enabled }),
    onSuccess: () => {
      toast.success(m.favourites_setting_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.wishlist.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="flex max-w-lg flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.enable_favourites()}
          checked={enabled}
          disabled={!canWrite || save.isPending}
          onCheckedChange={setEnabled}
        />
        <Text size="small">{m.enable_favourites()}</Text>
      </div>
      <Text size="small" className="text-muted-foreground">
        {m.lets_signed_in_customers_save_products_from_the()}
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
