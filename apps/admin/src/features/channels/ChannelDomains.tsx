import {
  Alert,
  Badge,
  Button,
  Container,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Plus, Star, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import type { ChannelDetail } from "./channelForm"

type Action = "add" | "remove" | "setPrimary"

/** Domains table with add, remove and make-primary; the API refuses changes that would lock the owner out. */
export function ChannelDomains({ channel }: { channel: ChannelDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("channels:write")
  const [draft, setDraft] = useState("")
  const [error, setError] = useState<string | null>(null)

  const write = useMutation({
    mutationFn: ({ action, domain }: { action: Action; domain: string }) =>
      rpc.admin.channels.domains[action]({ id: channel.id, domain }),
    onSuccess: (_result, { action }) => {
      setError(null)
      if (action === "add") setDraft("")
      toast.success(m.domains_updated())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.channels.key() })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.trim()) write.mutate({ action: "add", domain: draft.trim() })
  }

  return (
    <SettingsSection title={m.domains()}>
      <Container className="flex flex-col gap-3">
        {error ? <Alert variant="error">{error}</Alert> : null}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.domain()}</TableHeaderCell>
              <TableHeaderCell>{m.mode()}</TableHeaderCell>
              {canWrite ? <TableHeaderCell /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {channel.domains.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canWrite ? 3 : 2}>
                  <Text size="small" className="text-muted-foreground">
                    {m.no_domains_yet()}
                  </Text>
                </TableCell>
              </TableRow>
            ) : (
              channel.domains.map((d) => (
                <TableRow key={d.domain}>
                  <TableCell>{d.domain}</TableCell>
                  <TableCell>
                    {d.isPrimary ? <Badge color="green">{m.primary()}</Badge> : d.secondaryMode}
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="flex justify-end gap-2">
                      {d.isPrimary ? null : (
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={write.isPending}
                          onClick={() => write.mutate({ action: "setPrimary", domain: d.domain })}
                        >
                          <Star aria-hidden />
                          {m.make_primary()}
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="danger"
                        aria-label={m.remove_4({ domain: d.domain })}
                        disabled={write.isPending}
                        onClick={() => write.mutate({ action: "remove", domain: d.domain })}
                      >
                        <Trash2 aria-hidden />
                        {m.remove_2()}
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {canWrite ? (
          <form className="flex items-end gap-2" onSubmit={add} noValidate>
            <div className="flex flex-1 flex-col gap-1">
              <Label htmlFor="new-domain">{m.new_domain()}</Label>
              <Input
                id="new-domain"
                placeholder="shop.example.com"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" isLoading={write.isPending}>
              <Plus aria-hidden />
              {m.add_domain()}
            </Button>
          </form>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
