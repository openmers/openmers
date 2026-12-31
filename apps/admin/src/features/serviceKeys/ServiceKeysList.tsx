import { Alert, Button, Container, prompt, Text, toast } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { ServiceKeyForm } from "./ServiceKeyForm"

type ServiceKey = Awaited<ReturnType<typeof rpc.admin.serviceKeys.list>>["items"][number]

/** Keys of outside services this shop is connected to; absent while there are none. */
export function ServiceKeysList() {
  const { canGlobal } = usePermissions()
  const query = useQuery({
    ...rpc.admin.serviceKeys.list.queryOptions({ input: {} }),
    enabled: canGlobal("apps:write"),
  })
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data || query.data.items.length === 0) return null
  return (
    <SettingsSection
      title={m.keys_of_other_services()}
      hint={m.given_to_connect_a_service_in_the_chat()}
    >
      <Container className="py-1">
        <ul className="flex flex-col divide-y">
          {query.data.items.map((item) => (
            <KeyRow key={item.name} item={item} />
          ))}
        </ul>
      </Container>
    </SettingsSection>
  )
}

function KeyRow({ item }: { item: ServiceKey }) {
  const [replacing, setReplacing] = useState(false)
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.serviceKeys.remove({ name: item.name }),
    onSuccess: () => {
      toast.success(m.key_deleted())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.serviceKeys.list.key() })
    },
    onError: (error) => toast.error(serverErrorMessage(error)),
  })
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Text size="small" weight="plus" className="break-words">
            {item.name}
          </Text>
          <Text size="small" className="break-words text-muted-foreground">
            {item.hosts.join(", ")}
            {item.ending ? m.ends_in({ ending: item.ending }) : null}
          </Text>
        </div>
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => setReplacing(!replacing)}
        >
          {m.replace()}
        </Button>
        <Button
          type="button"
          size="small"
          variant="danger"
          isLoading={remove.isPending}
          onClick={async () => {
            const ok = await prompt({
              title: m.delete_4({ name: item.name }),
              description: m.what_uses_this_key_stops_working_until_you(),
              confirmText: m.delete(),
            })
            if (ok) remove.mutate()
          }}
        >
          <Trash2 aria-hidden />
          {m.delete()}
        </Button>
      </div>
      {replacing ? (
        <ServiceKeyForm
          name={item.name}
          hosts={item.hosts}
          onSaved={() => {
            setReplacing(false)
            toast.success(m.key_replaced())
          }}
        />
      ) : null}
    </li>
  )
}
