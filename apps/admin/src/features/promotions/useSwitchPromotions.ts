import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { PromotionListItem } from "./promotionsForm"

type Row = Pick<PromotionListItem, "publicId" | "version" | "name" | "enabled">

/** Turns the chosen promotions on or off; one that someone else just changed is named, not overwritten. */
export function useSwitchPromotions(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rows, enabled }: { rows: Row[]; enabled: boolean }) => {
      const wanted = rows.filter((row) => row.enabled !== enabled)
      const failed: string[] = []
      let reason = ""
      for (const { publicId, version, name } of wanted) {
        try {
          await rpc.admin.promotions.update({ publicId, version, patch: { enabled } })
        } catch (error) {
          failed.push(name)
          reason = toApiError(error).message
        }
      }
      return { changed: wanted.length - failed.length, failed, reason }
    },
    onSuccess: ({ changed, failed, reason }) => {
      if (failed.length > 0) {
        toast.error(`${m.promotions_not_changed({ names: failed.join(", ") })}. ${reason}`)
      } else toast.success(m.promotions_changed({ count: changed }))
      onDone()
      void queryClient.invalidateQueries({ queryKey: rpc.admin.promotions.key() })
    },
  })
}
