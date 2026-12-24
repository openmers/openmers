import { Button, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { type AppListItem, serverErrorMessage } from "./appsForm"

/** Resumes webhook deliveries for an app suspended after repeated failures. */
export function ResumeWebhooks({ app }: { app: AppListItem }) {
  const queryClient = useQueryClient()
  const resume = useMutation({
    mutationFn: () => rpc.admin.apps.resumeWebhooks({ id: app.id }),
    onSuccess: () => {
      toast.success(m.webhooks_resumed())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.apps.key() })
    },
    onError: (failure) => toast.error(serverErrorMessage(failure)),
  })

  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={resume.isPending}
      onClick={() => resume.mutate()}
    >
      {m.resume_webhooks()}
    </Button>
  )
}
