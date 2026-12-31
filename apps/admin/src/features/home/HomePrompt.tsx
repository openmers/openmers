import { useStore } from "@nanostores/react"
import { IconButton, Tooltip, toast } from "@openmers/ui"
import { PanelRight } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { useCsvAttachment } from "../builder/ChatAttachment"
import { ChatComposer } from "../builder/ChatComposer"
import { RecentChats } from "../builder/RecentChats"
import { $sideChat, openSideChat } from "../builder/sideChatState"
import { useStartChat } from "../builder/useStartChat"
import { HomeStarts, type Start, StartTag } from "./HomeStarts"

/** Asks the assistant from the home screen: the answer comes in the chat beside it, whose box then takes over. */
export function HomePrompt() {
  const [draft, setDraft] = useState("")
  const [start, setStart] = useState<Start>()
  const box = useRef<HTMLDivElement>(null)
  const csv = useCsvAttachment()
  const status = useQuery(rpc.admin.agent.status.queryOptions())
  const chat = useStartChat()
  const { open } = useStore($sideChat)
  if (status.data?.configured === false || open) return null

  function ask(text: string) {
    chat.mutate(
      {
        text: [start?.ask, text].filter(Boolean).join("\n\n"),
        ...(csv.attachment ? { attachment: csv.attachment } : {}),
      },
      {
        onSuccess: (id) => {
          setDraft("")
          setStart(undefined)
          csv.clear()
          openSideChat(id)
        },
        onError: (error) => toast.error(toApiError(error).message),
      },
    )
  }

  return (
    <div ref={box} className="flex flex-col">
      <div className="relative z-10">
        <ChatComposer
          draft={draft}
          onDraft={setDraft}
          onSubmit={ask}
          csv={csv}
          models={[]}
          model=""
          onModel={() => {}}
          pending={chat.isPending}
          disabled={!status.data}
          topic={
            start ? <StartTag start={start} onRemove={() => setStart(undefined)} /> : undefined
          }
          placeholder={start ? m.start_details() : undefined}
          actions={
            <>
              <RecentChats variant="transparent" />
              <Tooltip content={m.side_open()} asChild>
                <IconButton
                  type="button"
                  variant="transparent"
                  aria-label={m.side_open()}
                  onClick={() => openSideChat()}
                >
                  <PanelRight aria-hidden />
                </IconButton>
              </Tooltip>
            </>
          }
        />
      </div>
      <HomeStarts
        picked={start}
        onPick={(picked) => {
          setStart(picked)
          box.current?.querySelector("textarea")?.focus()
        }}
        disabled={!status.data || chat.isPending}
      />
    </div>
  )
}
