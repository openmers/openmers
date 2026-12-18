import {
  Alert,
  Button,
  Container,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Heading,
  Hint,
  Label,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { ThemeColorFields } from "./ThemeColorFields"
import {
  applyColorField,
  type ColorSettingKey,
  colorFieldErrors,
  isConflict,
  parseSettings,
  serverErrorMessage,
  settingsText,
  type ThemeState,
} from "./themeForm"

type Props = { state: ThemeState; canWrite: boolean }

/** Draft editor: saves settings only; publishing is a separate confirmed action. */
export function ThemeSettingsEditor({ state, canWrite }: Props) {
  const queryClient = useQueryClient()
  const [text, setText] = useState(() => settingsText(state))
  const [errors, setErrors] = useState<{ json?: string; form?: string }>({})
  const themeId = state.theme?.id
  // Publishing keeps the stored draft, so only a draft that differs from the live copy is pending.
  const pending =
    state.settings.draft !== null &&
    JSON.stringify(state.settings.draft) !== JSON.stringify(state.settings.published)
  const canSave = canWrite && themeId !== undefined
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })

  const save = useMutation({
    mutationFn: (settings: Record<string, unknown>) =>
      rpc.admin.themes.saveDraftSettings({
        themeId: themeId ?? "",
        settings,
        expectedVersion: state.settings.version,
      }),
    onSuccess: () => {
      toast.success("Draft settings saved")
      setErrors({})
      void refresh()
    },
    onError: (error) => {
      setErrors({ form: serverErrorMessage(error) })
      if (isConflict(error)) void refresh()
    },
  })

  const parsedText = parseSettings(text)
  const settingsObject = parsedText.ok ? parsedText.value : null

  function updateColor(key: ColorSettingKey, value: string) {
    if (!parsedText.ok) return
    setErrors({})
    setText(JSON.stringify(applyColorField(parsedText.value, key, value), null, 2))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseSettings(text)
    if (!parsed.ok) {
      setErrors({ json: parsed.error })
      return
    }
    if (Object.keys(colorFieldErrors(parsed.value)).length > 0) {
      setErrors({ form: "Fix the invalid color values before saving." })
      return
    }
    setErrors({})
    save.mutate(parsed.value)
  }

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Heading level="h2">Settings</Heading>
        <Text size="small" className="text-muted-foreground">
          Version {state.settings.version}
        </Text>
      </div>
      <Text size="small" className="text-muted-foreground">
        {pending
          ? "A draft is saved; publishing replaces the live settings."
          : "Edit the published settings document to start a draft."}
      </Text>
      {themeId ? null : (
        <Alert variant="warning">
          No theme is linked to this channel, so settings cannot be saved.
        </Alert>
      )}
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <ThemeColorFields settings={settingsObject} onChange={updateColor} />
        <div className="flex flex-col gap-1">
          <Label htmlFor="theme-settings">Settings JSON</Label>
          <Textarea
            id="theme-settings"
            className="min-h-64 font-mono"
            spellCheck={false}
            value={text}
            aria-invalid={errors.json ? true : undefined}
            aria-describedby={errors.json ? "theme-settings-error" : undefined}
            onChange={(event) => setText(event.target.value)}
          />
          {errors.json ? (
            <Hint id="theme-settings-error" variant="error">
              {errors.json}
            </Hint>
          ) : (
            <Hint>The API exposes no settings schema, so the document is edited as JSON.</Hint>
          )}
        </div>
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        {canSave ? (
          <div className="flex justify-end gap-2">
            <Button type="submit" variant="secondary" isLoading={save.isPending}>
              Save draft
            </Button>
            {pending ? (
              <PublishSettings themeId={themeId} version={state.settings.version} />
            ) : null}
          </div>
        ) : null}
      </form>
    </Container>
  )
}

/** Confirmed publish copies the saved draft over the live settings; no build/deploy is triggered. */
function PublishSettings({ themeId, version }: { themeId: string; version: number }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const publish = useMutation({
    mutationFn: () => rpc.admin.themes.publishSettings({ themeId, expectedVersion: version }),
    onSuccess: () => {
      toast.success("Theme settings published")
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })
    },
    onError: (failure) => setError(serverErrorMessage(failure)),
  })

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        Publish
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Publish theme settings</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              Publishing replaces the live settings with the saved draft. The theme build is not
              rebuilt.
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={publish.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button type="button" isLoading={publish.isPending} onClick={() => publish.mutate()}>
              Publish settings
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
