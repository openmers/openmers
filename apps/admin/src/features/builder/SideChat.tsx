import { useStore } from "@nanostores/react"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from "@openmers/ui"
import { History, Maximize2, Plus, X } from "@openmers/ui/icons"
import { useLocation, useNavigate } from "@tanstack/react-router"
import logo from "../../assets/logo.png"
import { setAdminMode } from "../../lib/adminMode"
import { m } from "../../paraglide/messages.js"
import { useCurrentPageTitle } from "../shell/usePageTitle"
import { Conversation } from "./Conversation"
import { $sideChat, closeSideChat, newSideChat, openSideChat } from "./sideChatState"
import { useAgent } from "./useAgent"
import { useFollowAgent } from "./useFollowAgent"

/** The assistant beside the screen that is open: it knows the page, and opens others in its place. */
export function SideChat() {
  const stored = useStore($sideChat).sessionId
  const agent = useAgent(stored)
  // the stored chat may be another admin's of this browser
  const sessionId = agent.transcript.isError ? undefined : stored
  const navigate = useNavigate()
  const path = useLocation({ select: ({ pathname }) => pathname })
  const title = useCurrentPageTitle()?.title
  useFollowAgent()
  const sessions = agent.sessions.data?.items ?? []

  function expand() {
    setAdminMode("agent")
    void navigate(sessionId ? { to: "/s/$sessionId", params: { sessionId } } : { to: "/" })
  }

  return (
    <aside
      aria-label={m.chat()}
      className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-background md:rounded-2xl"
    >
      <div className="flex shrink-0 items-center gap-2 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="small" variant="secondary">
              <History aria-hidden />
              {m.side_recent()}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuItem onSelect={newSideChat}>
              <Plus aria-hidden />
              {m.side_new()}
            </DropdownMenuItem>
            {sessions.length > 0 ? <DropdownMenuSeparator /> : null}
            {sessions.slice(0, 20).map(({ id, title }) => (
              <DropdownMenuItem key={id} onSelect={() => openSideChat(id)}>
                <span className="truncate">{title}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <IconButton
          type="button"
          className="ms-auto"
          aria-label={m.side_expand()}
          title={m.side_expand()}
          onClick={expand}
        >
          <Maximize2 aria-hidden />
        </IconButton>
        <IconButton
          type="button"
          aria-label={m.side_close()}
          title={m.side_close()}
          onClick={closeSideChat}
        >
          <X aria-hidden />
        </IconButton>
      </div>
      <Conversation
        key={sessionId}
        agent={agent}
        sessionId={sessionId}
        page={title ? { path, title } : { path }}
        onStarted={openSideChat}
        empty={
          <div className="m-auto flex flex-col items-center gap-3 text-center">
            <img src={logo} alt="" width={40} height={40} className="size-10" />
            <p className="font-medium text-xl tracking-tight">{m.side_begin()}</p>
          </div>
        }
      />
    </aside>
  )
}
