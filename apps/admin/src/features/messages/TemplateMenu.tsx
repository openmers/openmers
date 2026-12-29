import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  prompt,
  toast,
} from "@openmers/ui"
import { ChevronDown } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { SavedContent } from "./ContentFields"
import { useStarts } from "./starts"

/** Puts a template in the place of what a message says (not of the way it is sent), or keeps what it says as a template. */
export function TemplateMenu({
  content,
  onPick,
}: {
  content: SavedContent
  onPick: (content: SavedContent) => void
}) {
  const { ready, own = [] } = useStarts()
  const queryClient = useQueryClient()
  const keep = useMutation({
    mutationFn: () => {
      const name = (content.subject.trim() || m.tpl_new()).slice(0, 120)
      return rpc.admin.messageTemplates.create({ name, ...content })
    },
    onSuccess: () => {
      toast.success(m.tpl_kept())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.messageTemplates.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  async function pick(next: SavedContent) {
    const written = content.blocks.length > 0 || content.subject.trim() !== ""
    const title = m.tpl_replace()
    const description = m.tpl_replace_hint()
    if (!written || (await prompt({ title, description, confirmText: m.tpl_use() })))
      onPick({ ...next, channel: content.channel })
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="secondary" isLoading={keep.isPending}>
          {m.tpl_menu()}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={content.blocks.length === 0} onSelect={() => keep.mutate()}>
          {m.tpl_keep()}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {own.map((one) => (
          <DropdownMenuItem key={one.id} onSelect={() => void pick(one)}>
            {one.name}
          </DropdownMenuItem>
        ))}
        {own.length > 0 ? <DropdownMenuSeparator /> : null}
        {ready
          .filter(({ id }) => id !== "blank")
          .map((one) => (
            <DropdownMenuItem key={one.id} onSelect={() => void pick(one)}>
              {one.label}
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
