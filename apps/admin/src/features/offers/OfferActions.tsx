import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  formatDate,
  IconButton,
  prompt,
  toast,
} from "@openmers/ui"
import { CircleCheck, Copy, Ellipsis, EyeOff, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { Offer } from "./kinds"

/** Publish or pause, copy and delete. */
export function OfferActions({ offer, dirty }: { offer: Offer; dirty: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { publicId, kind, name, startsAt, status } = offer
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.offers.key() })
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const publish = useMutation({
    mutationFn: () => rpc.admin.offers.publish({ publicId }),
    onSuccess: refresh,
    onError,
  })
  const pause = useMutation({
    mutationFn: () => rpc.admin.offers.pause({ publicId }),
    onSuccess: refresh,
    onError,
  })
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.offers.duplicate({ publicId }),
    onSuccess: async (copy) => {
      await navigate({
        to: "/offers/$kind/$offerId",
        params: { kind, offerId: copy.publicId },
      })
      void refresh()
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.offers.delete({ publicId }),
    onSuccess: async () => {
      toast.success(m.offers_deleted())
      await navigate({ to: "/offers/$kind", params: { kind }, ignoreBlocker: true })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.offers.list.key() })
    },
    onError,
  })
  const pending = [publish, pause, duplicate, remove].some(({ isPending }) => isPending)
  const on = status === "live" || status === "scheduled"

  async function askPublish() {
    const later = startsAt !== null && startsAt > Date.now()
    const agreed = await prompt({
      title: m.offers_publish_title({ name }),
      description: later
        ? m.offers_publish_later({ date: formatDate(startsAt) })
        : m.offers_publish_now(),
      confirmText: m.offers_publish(),
      variant: "confirmation",
    })
    if (agreed) publish.mutate()
  }

  async function askDelete() {
    const title = m.delete_2({ name })
    const description = m.this_cannot_be_undone()
    if (await prompt({ title, description, confirmText: m.delete() })) remove.mutate()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton type="button" size="small" aria-label={m.offers_more()} disabled={pending}>
            <Ellipsis aria-hidden />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={dirty} onSelect={() => duplicate.mutate()}>
            <Copy aria-hidden />
            {m.duplicate()}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void askDelete()}>
            <Trash2 aria-hidden />
            {m.delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {on ? (
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={pending}
          onClick={() => pause.mutate()}
        >
          <EyeOff aria-hidden />
          {m.offers_pause()}
        </Button>
      ) : (
        <Button
          type="button"
          size="small"
          disabled={pending || dirty}
          title={dirty ? m.offers_save_first() : undefined}
          onClick={() => void askPublish()}
        >
          <CircleCheck aria-hidden />
          {m.offers_publish()}
        </Button>
      )}
    </>
  )
}
