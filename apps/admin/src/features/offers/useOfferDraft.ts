import type { OfferAudience } from "@openmers/contract/offers"
import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import type { Offer, OfferPatch } from "./kinds"

/**
 * A sales tool with what was typed and not saved yet. Only changed settings are kept, so what the
 * assistant changes meanwhile shows beside them.
 */
export function useOfferDraft(offer: Offer) {
  const canWrite = usePermissions().can("promotions:write")
  const queryClient = useQueryClient()
  const [patch, setPatch] = useState<OfferPatch>({})
  const [ahead, setAhead] = useState<Record<string, unknown>[]>([])
  const dirty = Object.keys(patch).length > 0
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const save = useMutation({
    mutationFn: () => rpc.admin.offers.update({ publicId: offer.publicId, ...patch }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: rpc.admin.offers.key() })
      setPatch({})
      toast.success(m.offers_saved())
    },
  })
  const shown: Offer = {
    ...offer,
    ...patch,
    config: { ...offer.config, ...patch.config } as Offer["config"],
    audience: { ...offer.audience, ...patch.audience } as OfferAudience,
  }
  return {
    offer,
    shown,
    /** Settings typed and not saved, for the preview. */
    typed: patch.config,
    /** The same with one that may be chosen next, for the preview to be ready. */
    ahead,
    dirty,
    locked: !canWrite || save.isPending,
    canWrite,
    save,
    discard: () => setPatch({}),
    set: (change: OfferPatch) => setPatch((now) => ({ ...now, ...change })),
    setConfig: (key: string, value: unknown) => {
      setAhead([])
      setPatch((now) => ({ ...now, config: { ...now.config, [key]: value } }))
    },
    expect: (key: string, values: unknown[]) =>
      setAhead(values.map((value) => ({ ...patch.config, [key]: value }))),
    setAudience: (change: Partial<OfferAudience>) =>
      setPatch((now) => ({ ...now, audience: { ...now.audience, ...change } })),
  }
}
export type OfferDraft = ReturnType<typeof useOfferDraft>
