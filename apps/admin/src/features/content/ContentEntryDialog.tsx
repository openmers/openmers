import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Switch,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { CustomFieldsEditor } from "../customFields/CustomFieldsEditor"
import type { FieldValues } from "../customFields/fieldTypes"
import { DeleteContent } from "./DeleteContent"
import type { ContentEntry, ContentType } from "./types"

type Props = {
  typeId: ContentType["id"]
  entry?: ContentEntry
  canWrite: boolean
  onClose: () => void
}

export function ContentEntryDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <FocusModal open={open} onOpenChange={(next) => !next && props.onClose()}>
      {open ? <Form {...props} /> : null}
    </FocusModal>
  )
}

function Form({ typeId, entry, canWrite, onClose }: Props) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(entry?.name ?? "")
  const [handle, setHandle] = useState(entry?.handle ?? "")
  const [active, setActive] = useState((entry?.status ?? "active") === "active")
  const [customFields, setCustomFields] = useState<FieldValues>(entry?.customFields ?? {})
  const save = useMutation({
    mutationFn: () => {
      const status = active ? ("active" as const) : ("draft" as const)
      const values = { name, handle: handle.trim() || undefined, status, customFields }
      return entry
        ? rpc.admin.contentEntries.update({ id: entry.id, version: entry.version, patch: values })
        : rpc.admin.contentEntries.create({ ...values, typeId })
    },
    onSuccess: () => {
      toast.success(entry ? m.entry_saved() : m.entry_added())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.contentEntries.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.contentTypes.key() })
      onClose()
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }
  return (
    <FocusModalContent>
      <form onSubmit={submit}>
        <FocusModalHeader>
          <FocusModalTitle>{entry ? entry.name : m.new_entry()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-4">
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          <fieldset disabled={!canWrite} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="entry-name">{m.name()}</Label>
                <Input
                  id="entry-name"
                  value={name}
                  maxLength={200}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="entry-handle">{m.handle()}</Label>
                <Input
                  id="entry-handle"
                  value={handle}
                  maxLength={80}
                  onChange={(event) => setHandle(event.target.value)}
                />
                <Hint>{m.made_from_the_name_when_empty()}</Hint>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="entry-active" checked={active} onCheckedChange={setActive} />
              <Label htmlFor="entry-active">{m.active_shown_where_it_is_used()}</Label>
            </div>
          </fieldset>
          <CustomFieldsEditor
            entity={typeId}
            value={customFields}
            disabled={!canWrite}
            onChange={setCustomFields}
          />
        </FocusModalBody>
        <FocusModalFooter>
          {entry && canWrite ? (
            <DeleteContent
              name={entry.name}
              note={m.pages_that_show_it_stop_showing_it_this()}
              remove={() => rpc.admin.contentEntries.delete({ id: entry.id })}
              onDone={onClose}
            />
          ) : null}
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              {canWrite ? m.cancel() : m.close()}
            </Button>
          </FocusModalClose>
          {canWrite ? (
            <Button type="submit" isLoading={save.isPending} disabled={name.trim() === ""}>
              {m.save()}
            </Button>
          ) : null}
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
