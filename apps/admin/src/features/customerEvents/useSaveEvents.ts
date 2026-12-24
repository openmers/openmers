import type { CustomerEvents } from "@openmers/contract"
import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Saves the consent switch and the pixels together, as the API keeps them. */
export function useSaveEvents() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (events: CustomerEvents) => rpc.admin.customerEvents.update(events),
    onSuccess: () => {
      toast.success(m.customer_events_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.customerEvents.get.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
}
