import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { coverMediaOptions } from "../blog/postsForm"

type StoreSettings = { address: string; logoMediaId: string | null; logoUrl: string | null }

/** Settings → Store details: the address and logo printed on documents and in e-mails. */
export function StoreSettingsPage() {
  const query = useQuery(rpc.admin.store.settings.get.queryOptions())

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">Store details</Heading>
      {/* Keyed by the server copy: an update reload restarts the form from saved values. */}
      <StoreSettingsForm key={JSON.stringify(query.data)} settings={query.data} />
    </Container>
  )
}

function StoreSettingsForm({ settings }: { settings: StoreSettings }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("settings:write")
  const canReadMedia = can("media:read")
  const [address, setAddress] = useState(settings.address)
  const [logoMediaId, setLogoMediaId] = useState(settings.logoMediaId ?? "")
  const media = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 50, mime: "image/" } }),
    enabled: canReadMedia,
  })
  const current =
    settings.logoMediaId && settings.logoUrl
      ? { publicId: settings.logoMediaId, url: settings.logoUrl }
      : null
  const options = coverMediaOptions(media.data?.items ?? [], current)
  const selected = options.find((item) => item.publicId === logoMediaId)

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.store.settings.update({
        address: address.trim(),
        // Only a changed logo is sent, so an unchanged (maybe since deleted) one is not re-checked.
        ...(logoMediaId !== (settings.logoMediaId ?? "")
          ? { logoMediaId: logoMediaId || null }
          : {}),
      }),
    onSuccess: () => {
      toast.success("Store details saved")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.store.settings.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form className="flex max-w-lg flex-col gap-3" onSubmit={submit} noValidate>
      <fieldset className="flex flex-col gap-3" disabled={!canSave}>
        <div className="flex flex-col gap-1">
          <Label htmlFor="store-address">Store address</Label>
          <Textarea
            id="store-address"
            rows={4}
            maxLength={1000}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Hint>Printed on order documents, return labels and e-mails. Leave empty to hide.</Hint>
        </div>
        {canReadMedia ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="store-logo">Logo</Label>
            <div className="flex items-center gap-3">
              <Select
                value={logoMediaId || "none"}
                onValueChange={(value) => setLogoMediaId(value === "none" ? "" : value)}
              >
                <SelectTrigger id="store-logo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No logo</SelectItem>
                  {options.map((item, index) => (
                    <SelectItem key={item.publicId} value={item.publicId}>
                      Image {index + 1}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selected ? (
                <img
                  src={selected.url}
                  alt="Selected logo"
                  className="h-16 w-16 rounded border border-border object-contain"
                />
              ) : null}
            </div>
            <Hint>Pick a public image from the media library.</Hint>
          </div>
        ) : null}
      </fieldset>
      {canSave ? (
        <div className="flex justify-end">
          <Button type="submit" isLoading={save.isPending}>
            Save
          </Button>
        </div>
      ) : null}
    </form>
  )
}
