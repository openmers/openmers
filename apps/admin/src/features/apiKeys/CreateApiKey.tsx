import {
  Alert,
  Button,
  Checkbox,
  Copy,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Text,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PermissionsField } from "../roles/PermissionsField"
import {
  type ApiKeyCreateInput,
  type ApiKeyCreateResult,
  buildCreate,
  type ChannelOption,
  type CreateErrors,
  type CreateValues,
  emptyCreate,
} from "./apiKeysForm"

const MCP_ADDRESS = `${window.location.origin}/api/mcp`

/** Opens the create dialog and shows the secret once, then forgets it on close. */
export function CreateApiKey() {
  const queryClient = useQueryClient()
  const { can, permissions } = usePermissions()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<CreateValues>(emptyCreate)
  const [errors, setErrors] = useState<CreateErrors>({})
  const [result, setResult] = useState<ApiKeyCreateResult | null>(null)
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: open && can("channels:read"),
  })

  const create = useMutation({
    mutationFn: (input: ApiKeyCreateInput) => rpc.admin.apiKeys.create(input),
    onSuccess: (data) => {
      setResult(data)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.apiKeys.key() })
    },
    onError: (failure) => setErrors({ form: toApiError(failure).message }),
  })

  function close() {
    setOpen(false)
    setValues(emptyCreate)
    setErrors({})
    setResult(null)
  }

  function openDialog() {
    setValues(emptyCreate)
    setErrors({})
    setResult(null)
    setOpen(true)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const built = buildCreate(values)
    setErrors(built.errors)
    if (built.input) create.mutate(built.input)
  }

  function toggleChannel(id: string, checked: boolean) {
    setValues((current) => ({
      ...current,
      channelIds: checked
        ? [...current.channelIds, id]
        : current.channelIds.filter((item) => item !== id),
    }))
  }

  return (
    <>
      <Button size="small" variant="secondary" className="ms-auto" onClick={openDialog}>
        {m.create_api_key()}
      </Button>
      <FocusModal open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <FocusModalContent>
          {result ? (
            <>
              <FocusModalHeader>
                <FocusModalTitle>{m.api_key_created()}</FocusModalTitle>
              </FocusModalHeader>
              <FocusModalBody className="flex flex-col gap-3">
                <Alert variant="warning">{m.this_key_is_shown_only_once_copy_it()}</Alert>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="api-key-secret">{m.api_key()}</Label>
                  <div className="flex items-center gap-2">
                    <Input id="api-key-secret" readOnly value={result.key} />
                    <Copy content={result.key} />
                  </div>
                  <Hint>
                    {m.prefix_identifies_this_key_in_the_list({ keyPrefix: result.keyPrefix })}
                  </Hint>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="api-key-mcp">{m.address_for_ai_agents_mcp()}</Label>
                  <div className="flex items-center gap-2">
                    <Input id="api-key-mcp" readOnly value={MCP_ADDRESS} />
                    <Copy content={MCP_ADDRESS} />
                  </div>
                  <Hint>{m.add_it_to_your_agent_with_this_key()}</Hint>
                </div>
              </FocusModalBody>
              <FocusModalFooter>
                <Button type="button" onClick={close}>
                  {m.done()}
                </Button>
              </FocusModalFooter>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              <FocusModalHeader>
                <FocusModalTitle>{m.create_api_key()}</FocusModalTitle>
              </FocusModalHeader>
              <FocusModalBody className="flex flex-col gap-3">
                <FocusModalDescription>
                  {m.the_key_acts_as_this_admin_limited_to()}
                </FocusModalDescription>
                {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}

                <div className="flex flex-col gap-1">
                  <Label htmlFor="api-key-name">{m.name()}</Label>
                  <Input
                    id="api-key-name"
                    value={values.name}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={errors.name ? "api-key-name-error" : undefined}
                    onChange={(event) => setValues({ ...values, name: event.target.value })}
                  />
                  {errors.name ? (
                    <Hint id="api-key-name-error" variant="error" role="alert">
                      {errors.name}
                    </Hint>
                  ) : (
                    <Hint>{m.use_a_name_that_says_where_the_key()}</Hint>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <Label>{m.permissions()}</Label>
                  <PermissionsField
                    permissions={permissions}
                    value={values.permissions}
                    disabled={create.isPending}
                    describedBy={errors.permissions ? "api-key-permissions-error" : undefined}
                    onChange={(next) => setValues({ ...values, permissions: next })}
                  />
                  {errors.permissions ? (
                    <Hint id="api-key-permissions-error" variant="error" role="alert">
                      {errors.permissions}
                    </Hint>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label>{m.channels()}</Label>
                  {(channels.data ?? []).length === 0 ? (
                    <Text size="small" className="text-muted-foreground">
                      {m.all_channels_channel_scoping_needs_channel_access()}
                    </Text>
                  ) : (
                    (channels.data ?? []).map((channel: ChannelOption) => (
                      <div key={channel.id} className="flex items-center gap-2">
                        <Checkbox
                          aria-label={channel.code}
                          checked={values.channelIds.includes(channel.id)}
                          disabled={create.isPending}
                          onCheckedChange={(checked) => toggleChannel(channel.id, checked === true)}
                        />
                        <Text size="small">{channel.code}</Text>
                      </div>
                    ))
                  )}
                  <Hint>{m.leave_every_channel_unchecked_to_allow_all_channels()}</Hint>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor="api-key-expires">{m.expires()}</Label>
                  <Input
                    id="api-key-expires"
                    type="date"
                    value={values.expiresOn}
                    disabled={create.isPending}
                    aria-invalid={errors.expiresOn ? true : undefined}
                    aria-describedby={errors.expiresOn ? "api-key-expires-error" : undefined}
                    onChange={(event) => setValues({ ...values, expiresOn: event.target.value })}
                  />
                  {errors.expiresOn ? (
                    <Hint id="api-key-expires-error" variant="error" role="alert">
                      {errors.expiresOn}
                    </Hint>
                  ) : (
                    <Hint>{m.optional_the_key_stops_working_after_this_day()}</Hint>
                  )}
                </div>
              </FocusModalBody>
              <FocusModalFooter>
                <FocusModalClose asChild>
                  <Button type="button" variant="secondary" disabled={create.isPending}>
                    {m.cancel()}
                  </Button>
                </FocusModalClose>
                <Button type="submit" isLoading={create.isPending}>
                  {m.create_key()}
                </Button>
              </FocusModalFooter>
            </form>
          )}
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
