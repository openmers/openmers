import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openmers/ui"
import { History, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import type { ComponentProps } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { newSideChat, openSideChat } from "./sideChatState"

/** The admin's last chats; one opens in the chat beside the screen. */
export function RecentChats({ variant }: Pick<ComponentProps<typeof Button>, "variant">) {
  const sessions = useQuery(rpc.admin.agent.sessions.list.queryOptions()).data?.items ?? []
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="small" variant={variant}>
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
  )
}
