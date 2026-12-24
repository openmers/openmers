import { Button, formatDate, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { Launch } from "./launchForm"

type Step = {
  label: string
  title: string
  description: string
  done: string
  primary?: boolean
  run: () => Promise<unknown>
}

function stepsOf({ publicId, name, status, startsAt, endsAt }: Launch): Step[] {
  if (status === "draft") {
    const start =
      startsAt === null || startsAt <= Date.now()
        ? m.launch_schedule_now()
        : m.launch_schedule_at({ date: formatDate(startsAt) })
    const end =
      endsAt === null
        ? m.launch_schedule_stays()
        : m.launch_schedule_until({ date: formatDate(endsAt) })
    return [
      {
        label: m.schedule_launch(),
        title: m.launch_schedule_title({ name }),
        description: `${start} ${end}`,
        done: m.launch_scheduled(),
        primary: true,
        run: () => rpc.admin.launches.schedule({ publicId }),
      },
    ]
  }
  if (status === "scheduled") {
    return [
      {
        label: m.back_to_draft(),
        title: m.back_to_draft(),
        description: m.launch_back_to_draft_hint(),
        done: m.launch_is_draft(),
        run: () => rpc.admin.launches.unschedule({ publicId }),
      },
    ]
  }
  if (status === "ended") return []
  const keep: Step = {
    label: m.keep_for_good(),
    title: m.launch_keep_title({ name }),
    description: m.launch_keep_hint(),
    done: m.launch_kept(),
    run: () => rpc.admin.launches.end({ publicId, keep: true }),
  }
  const end: Step = {
    label: m.end_now(),
    title: m.launch_end_title({ name }),
    description: m.launch_end_hint(),
    done: m.launch_ended_toast(),
    run: () => rpc.admin.launches.end({ publicId, keep: false }),
  }
  return endsAt === null ? [end] : [keep, end]
}

/** What the launch can do next; each step says what happens before it does it. */
export function LaunchActions({ launch, disabled }: { launch: Launch; disabled: boolean }) {
  const queryClient = useQueryClient()
  const act = useMutation({
    mutationFn: (step: Step) => step.run(),
    onSuccess: (_, step) => toast.success(step.done),
    onError: (error) => toast.error(toApiError(error).message),
    // Promotions, price lists and the theme carry the change too.
    onSettled: () => queryClient.invalidateQueries(),
  })
  return stepsOf(launch).map((step) => (
    <Button
      key={step.label}
      type="button"
      size="small"
      variant={step.primary ? "primary" : "secondary"}
      disabled={disabled || act.isPending}
      onClick={async () => {
        const { title, description, label: confirmText } = step
        const ok = await prompt({ title, description, confirmText, variant: "confirmation" })
        if (ok) act.mutate(step)
      }}
    >
      {step.label}
    </Button>
  ))
}
