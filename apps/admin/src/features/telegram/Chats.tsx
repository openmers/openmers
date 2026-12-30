import { Badge, Button, Container, Text, toast } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { RemoveButton } from "../../components/RemoveButton"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OpenInTelegram } from "./OpenInTelegram"
import type { TelegramStatus } from "./TelegramPage"

type Chat = TelegramStatus["chats"][number]

/** Who gets the new orders: a bot writes only to somebody who opened it, or put it into a group. */
export function Chats({
  status: { chats, joinUrl, groupUrl },
  canWrite,
  adding,
  setAdding,
}: {
  status: TelegramStatus
  canWrite: boolean
  adding: boolean
  setAdding: (adding: boolean) => void
}) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: ({ id }: Chat) => rpc.admin.telegram.removeChat({ id }),
    onSuccess: (_, { name }) => {
      toast.success(m.tg_removed({ name }))
      return queryClient.invalidateQueries({ queryKey: rpc.admin.telegram.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const choose = canWrite && joinUrl && groupUrl && (adding || chats.length === 0)
  return (
    <>
      {chats.length > 0 ? (
        <Container className="flex flex-col gap-3">
          <ul className="flex flex-col divide-y">
            {chats.map((chat) => (
              <li key={chat.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                <Text size="small" className="min-w-0 flex-1 break-words">
                  <bdi>{chat.name}</bdi>
                </Text>
                <Badge>{chat.kind === "group" ? m.tg_group() : m.tg_person()}</Badge>
                {canWrite ? (
                  <RemoveButton
                    name={chat.name}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(chat)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {canWrite && joinUrl && !adding ? (
            <Button
              type="button"
              size="small"
              variant="secondary"
              className="self-start"
              onClick={() => setAdding(true)}
            >
              <Plus aria-hidden />
              {m.tg_add()}
            </Button>
          ) : null}
        </Container>
      ) : null}
      {choose ? (
        <Container className="flex flex-col gap-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <Way title={m.tg_for_me()} hint={m.tg_for_me_hint()}>
              <OpenInTelegram url={joinUrl} label={m.tg_be_owner()} />
            </Way>
            <Way title={m.tg_for_group()} hint={m.tg_for_group_hint()}>
              <OpenInTelegram url={groupUrl} label={m.tg_to_group()} />
            </Way>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text size="small" role="status" className="text-muted-foreground">
              {m.tg_waiting()}
            </Text>
            {chats.length > 0 ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setAdding(false)}
              >
                {m.close()}
              </Button>
            ) : null}
          </div>
        </Container>
      ) : chats.length === 0 ? (
        <Container>
          <Text size="small">{m.server_tg_nobody()}</Text>
        </Container>
      ) : null}
    </>
  )
}

function Way({
  title,
  hint,
  children,
}: {
  title: string
  hint: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 sm:min-h-20">
        <Text size="small" weight="plus">
          {title}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {hint}
        </Text>
      </div>
      {children}
    </div>
  )
}
