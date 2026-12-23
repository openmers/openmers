import type { CustomerEvents, Pixel } from "@openmers/contract"
import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Label,
  Skeleton,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { PixelFields } from "./PixelFields"

const MAX_PIXELS = 10
const EVENTS =
  "page_viewed, product_viewed, collection_viewed, search_submitted, product_added_to_cart, cart_viewed, checkout_started, checkout_completed"

const KINDS: { kind: Pixel["kind"]; label: string }[] = [
  { kind: "google", label: "Google tag" },
  { kind: "meta", label: "Meta pixel" },
  { kind: "custom", label: "Own code" },
]

function newPixel(kind: Pixel["kind"], name: string): Pixel {
  const base = { id: crypto.randomUUID(), name, enabled: true }
  if (kind === "google") return { ...base, kind, tag: "", purpose: "analytics" }
  if (kind === "meta") return { ...base, kind, tag: "", purpose: "marketing" }
  return { ...base, kind, code: "", purpose: "analytics" }
}

/** Settings → Customer events: pixels told what visitors do, once they agree. */
export function CustomerEventsPage() {
  const query = useQuery(rpc.admin.customerEvents.get.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
  return <EventsForm key={JSON.stringify(query.data)} saved={query.data} />
}

function EventsForm({ saved }: { saved: CustomerEvents }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [askConsent, setAskConsent] = useState(saved.askConsent)
  const [pixels, setPixels] = useState(saved.pixels ?? [])
  const save = useMutation({
    mutationFn: () => rpc.admin.customerEvents.update({ askConsent, pixels }),
    onSuccess: () => {
      toast.success("Customer events saved")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customerEvents.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <Container>
      <form onSubmit={submit}>
        <fieldset className="flex flex-col gap-4" disabled={!canWrite || save.isPending}>
          <div className="flex flex-col gap-1">
            <Heading level="h2">Customer events</Heading>
            <Text size="small" className="text-muted-foreground">
              Tell your measuring and advertising services what visitors do in the shop. Events:{" "}
              {EVENTS}.
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Switch id="ask-consent" checked={askConsent} onCheckedChange={setAskConsent} />
              <Label htmlFor="ask-consent">Ask visitors before anything is measured</Label>
            </div>
            <Hint variant={askConsent ? "info" : "error"}>
              {askConsent
                ? "A cookie notice shows once a pixel is on; nothing runs until the visitor agrees."
                : "Pixels run at once. The law of the EU, the UK, Türkiye and others asks for consent."}
            </Hint>
          </div>
          {pixels.map((pixel) => (
            <PixelFields
              key={pixel.id}
              pixel={pixel}
              onChange={(next) =>
                setPixels((current) => current.map((p) => (p.id === next.id ? next : p)))
              }
              onRemove={() => setPixels((current) => current.filter((p) => p.id !== pixel.id))}
            />
          ))}
          {canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              {KINDS.map(({ kind, label }) => (
                <Button
                  key={kind}
                  type="button"
                  size="small"
                  variant="secondary"
                  disabled={pixels.length >= MAX_PIXELS}
                  onClick={() => setPixels((current) => [...current, newPixel(kind, label)])}
                >
                  Add {label}
                </Button>
              ))}
              <Button type="submit" size="small" className="ml-auto" isLoading={save.isPending}>
                Save
              </Button>
            </div>
          ) : null}
        </fieldset>
      </form>
    </Container>
  )
}
