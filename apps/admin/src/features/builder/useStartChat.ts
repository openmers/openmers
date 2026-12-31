import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import type { ChatMessageInput } from "./useAgent"

/** Opens a new chat with its first message; answers with the id of the chat. */
export function useStartChat() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (message: ChatMessageInput) => {
      const { id } = await rpc.admin.agent.sessions.create({})
      await rpc.admin.agent.send({ sessionId: id, ...message })
      return id
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.agent.key() })
    },
  })
}
