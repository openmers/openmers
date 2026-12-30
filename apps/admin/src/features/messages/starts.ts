import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { meQuery } from "../../lib/session"
import type { SavedContent } from "./ContentFields"
import { readyTemplates } from "./readyTemplates"

export type MessageTemplate = Awaited<
  ReturnType<typeof rpc.admin.messageTemplates.list>
>["items"][number]

/** What a new message can start from: the shop's own templates and the ready ones. */
export function useStarts() {
  const { data } = useSuspenseQuery(meQuery())
  const query = useQuery(rpc.admin.messageTemplates.list.queryOptions())
  const ready = readyTemplates(data.languages[0])
  const own = query.data?.items
  const find = (from: string): SavedContent | undefined =>
    ready.find(({ id }) => id === from) ?? own?.find(({ id }) => id === from)
  return {
    ready,
    own,
    whatsapp: query.data?.whatsapp ?? false,
    sms: query.data?.sms ?? false,
    error: query.error,
    find,
  }
}
