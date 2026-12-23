import { Alert, Button, Container, Heading, PromptHost, prompt, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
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
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Keys of other services</Heading>
        <Text size="small" className="text-muted-foreground">
          Given to connect a service in the chat. Each is only ever sent to the addresses beside it.
        </Text>
      </div>
      <ul className="flex flex-col divide-y">
        {query.data.items.map((item) => (
          <KeyRow key={item.name} item={item} />
        ))}
      </ul>
      <PromptHost />
    </Container>
  )
}

function KeyRow({ item }: { item: ServiceKey }) {
  const [replacing, setReplacing] = useState(false)
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.serviceKeys.remove({ name: item.name }),
    onSuccess: () => {
      toast.success("Key deleted")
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
            {item.ending ? ` · ends in ${item.ending}` : null}
          </Text>
        </div>
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() => setReplacing(!replacing)}
        >
          Replace
        </Button>
        <Button
          type="button"
          size="small"
          variant="danger"
          isLoading={remove.isPending}
          onClick={async () => {
            const ok = await prompt({
              title: `Delete ${item.name}?`,
              description: "What uses this key stops working until you save it again.",
              confirmText: "Delete",
            })
            if (ok) remove.mutate()
          }}
        >
          Delete
        </Button>
      </div>
      {replacing ? (
        <ServiceKeyForm
          name={item.name}
          hosts={item.hosts}
          onSaved={() => {
            setReplacing(false)
            toast.success("Key replaced")
          }}
        />
      ) : null}
    </li>
  )
}
