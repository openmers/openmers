import { Hint, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AddressExamples } from "./AddressExamples"
import { StoreSectionForm } from "./StoreSectionForm"

/** Whether products and collections stand right behind the domain. */
export function StoreAddresses({ saved }: { saved: { short: boolean } }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [short, setShort] = useState(saved.short)
  const save = useMutation({
    mutationFn: () => rpc.admin.store.addresses.update({ short }),
    onSuccess: (next) => {
      toast.success(m.the_page_addresses_are_saved())
      queryClient.setQueryData(rpc.admin.store.addresses.get.queryOptions().queryKey, next)
      void navigate({ to: "/settings/store", ignoreBlocker: true })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <StoreSectionForm
      section="addresses"
      dirty={short !== saved.short}
      isPending={save.isPending}
      onSave={() => save.mutate()}
    >
      <SwitchRow
        label={m.short_addresses()}
        hint={m.short_addresses_example()}
        checked={short}
        onChange={setShort}
      />
      <AddressExamples short={short} />
      <Hint>{m.short_addresses_hint()}</Hint>
      <Hint>{m.short_addresses_clash()}</Hint>
    </StoreSectionForm>
  )
}
