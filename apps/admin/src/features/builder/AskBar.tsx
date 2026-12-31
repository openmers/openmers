import { useStore } from "@nanostores/react"
import { Button, cn, IconButton, toast } from "@openmers/ui"
import { ArrowUp, Mic, PanelRight, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { AnimatePresence, useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { useCurrentPageTitle } from "../shell/usePageTitle"
import { CsvAttachmentBar, CsvFileInput, useCsvAttachment } from "./ChatAttachment"
import { Mascot } from "./Mascot"
import { $sideChat, askSideChat, openSideChat } from "./sideChatState"
import { useDictation } from "./useDictation"
import { useStartChat } from "./useStartChat"

/**
 * At the bottom of every screen: one line to the assistant, whose answer comes in the chat beside the
 * screen. The home screen has a larger one of its own, and an open chat has its box.
 */
export function AskBar() {
  const { can } = usePermissions()
  const { open } = useStore($sideChat)
  const home = useLocation({ select: ({ pathname }) => pathname === "/home" })
  const still = useReducedMotion()
  const away = still ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }
  return (
    <AnimatePresence initial={false}>
      {can("agent:use") && !open && !home ? (
        <motion.div
          className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4"
          initial={away}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={away}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0, 1] }}
        >
          <Bar />
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

function Bar() {
  const [draft, setDraft] = useState("")
  const status = useQuery(rpc.admin.agent.status.queryOptions())
  const path = useLocation({ select: ({ pathname }) => pathname })
  const title = useCurrentPageTitle()?.title
  const csv = useCsvAttachment()
  const chat = useStartChat()
  const voice = useDictation(() => toast.error(m.ask_no_microphone()))
  const text = draft.trim()

  function ask() {
    if (!text || chat.isPending) return
    voice.stop()
    // without a model the chat says what is missing
    if (status.data?.configured === false) return askSideChat({ text })
    chat.mutate(
      {
        text,
        page: title ? { path, title } : { path },
        ...(csv.attachment ? { attachment: csv.attachment } : {}),
      },
      {
        onSuccess: openSideChat,
        onError: (error) => toast.error(toApiError(error).message),
      },
    )
  }

  return (
    <form
      aria-label={m.ask_label()}
      onSubmit={(event) => {
        event.preventDefault()
        ask()
      }}
      className={cn(
        "pointer-events-auto flex w-full flex-col gap-2 rounded-3xl border bg-background p-2 shadow-(--elevation-dialog) transition-all duration-500 ease-(--ease-emphasized) focus-within:max-w-120 motion-reduce:transition-none",
        text || csv.attachment || voice.listening ? "max-w-120" : "max-w-96",
      )}
    >
      {csv.attachment || csv.error ? (
        <div className="px-2 pt-1">
          <CsvAttachmentBar attachment={csv.attachment} error={csv.error} onRemove={csv.clear} />
        </div>
      ) : null}
      <div className="flex items-end gap-1">
        <label className="flex min-h-8 min-w-0 flex-1 cursor-text items-center gap-2 ps-1">
          <Mascot className="size-6 shrink-0" />
          <textarea
            rows={1}
            maxLength={8000}
            aria-label={m.message()}
            placeholder={voice.listening ? m.ask_listening() : m.ask_label()}
            value={draft}
            disabled={chat.isPending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              ask()
            }}
            className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base leading-5 outline-none placeholder:text-placeholder md:text-sm md:leading-5"
          />
        </label>
        <CsvFileInput inputRef={csv.inputRef} onPick={(file) => void csv.pick(file)} />
        <div className="flex h-8 shrink-0 items-center gap-1">
          <IconButton
            type="button"
            variant="transparent"
            aria-label={m.attach()}
            title={m.attach_csv_file()}
            onClick={() => csv.inputRef.current?.click()}
          >
            <Plus aria-hidden />
          </IconButton>
          {voice.supported ? (
            <IconButton
              type="button"
              variant="transparent"
              aria-label={m.ask_dictate()}
              title={m.ask_dictate()}
              aria-pressed={voice.listening}
              onClick={() =>
                voice.toggle((said) => setDraft([text, said.trim()].filter(Boolean).join(" ")))
              }
            >
              <Mic
                aria-hidden
                className={cn(voice.listening && "animate-pulse text-destructive")}
              />
            </IconButton>
          ) : null}
          {text || chat.isPending ? (
            <Button
              type="submit"
              className="size-8 rounded-full p-0"
              isLoading={chat.isPending}
              aria-label={m.send()}
            >
              <ArrowUp aria-hidden />
            </Button>
          ) : (
            <>
              <span aria-hidden className="mx-1 h-4 w-px bg-border" />
              <IconButton
                type="button"
                variant="transparent"
                aria-label={m.side_open()}
                title={m.side_open()}
                onClick={() => openSideChat()}
              >
                <PanelRight aria-hidden />
              </IconButton>
            </>
          )}
        </div>
      </div>
    </form>
  )
}
