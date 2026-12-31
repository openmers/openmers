import { toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useCsvAttachment } from "../builder/ChatAttachment"
import { ChatComposer } from "../builder/ChatComposer"
import { HomeStarts } from "./HomeStarts"

/** Asks the assistant from the home screen: the question opens a new chat. */
export function HomePrompt() {
  const [draft, setDraft] = useState("")
  const csv = useCsvAttachment()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const status = useQuery(rpc.admin.agent.status.queryOptions())
  const ask = useMutation({
    mutationFn: async (text: string) => {
      const { id } = await rpc.admin.agent.sessions.create({})
      await rpc.admin.agent.send({
        sessionId: id,
        text,
        ...(csv.attachment ? { attachment: csv.attachment } : {}),
      })
      return id
    },
    onSuccess: async (sessionId) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.agent.key() })
      await navigate({ to: "/s/$sessionId", params: { sessionId } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (status.data?.configured === false) return null
  return (
    <div className="flex flex-col gap-6">
      <ChatComposer
        draft={draft}
        onDraft={setDraft}
        onSubmit={(text) => ask.mutate(text)}
        csv={csv}
        models={[]}
        model=""
        onModel={() => {}}
        pending={ask.isPending}
        disabled={!status.data}
      />
      <HomeStarts onAsk={(text) => ask.mutate(text)} disabled={!status.data || ask.isPending} />
    </div>
  )
}
