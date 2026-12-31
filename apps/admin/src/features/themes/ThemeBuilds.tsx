import {
  Alert,
  Badge,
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
  Text,
  toast,
} from "@openmers/ui"
import { Undo2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import {
  buildColor,
  buildLabel,
  serverErrorMessage,
  type ThemeBuild,
  type ThemeState,
} from "./themeForm"

/** Live and rollback-target builds; rollback swaps builds only, never the settings. */
export function ThemeBuilds({ state, canWrite }: { state: ThemeState; canWrite: boolean }) {
  return (
    <SettingsSection title={m.builds()}>
      <Container className="flex flex-col gap-3">
        <BuildRow label={m.published()} build={state.publishedBuild} />
        <BuildRow label={m.previous()} build={state.previousBuild} />
        {canWrite && state.previousBuild ? <Rollback /> : null}
      </Container>
    </SettingsSection>
  )
}

function BuildRow({ label, build }: { label: string; build: ThemeBuild | null }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Text size="small" weight="plus" className="w-24">
        {label}
      </Text>
      {build ? (
        <>
          <Badge color={buildColor(build)}>
            {build.state === "ready" ? m.build_ready() : statusLabel(build.state)}
          </Badge>
          <Text size="small" className="text-muted-foreground">
            {buildLabel(build)}
          </Text>
        </>
      ) : (
        <Text size="small" className="text-muted-foreground">
          {m.none()}
        </Text>
      )}
    </div>
  )
}

/** Confirmed one-step rollback; the API keeps no settings versions to pick from. */
function Rollback() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rollback = useMutation({
    mutationFn: () => rpc.admin.themes.rollback(),
    onSuccess: () => {
      toast.success(m.rolled_back_to_the_previous_build())
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })
    },
    onError: (failure) => setError(serverErrorMessage(failure)),
  })

  return (
    <>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setError(null)
            setOpen(true)
          }}
        >
          <Undo2 aria-hidden />
          {m.roll_back()}
        </Button>
      </div>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.roll_back_build()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.the_previous_build_becomes_live_and_the_current()}
            </FocusModalDescription>
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={rollback.isPending}>
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={rollback.isPending}
              onClick={() => rollback.mutate()}
            >
              <Undo2 aria-hidden />
              {m.roll_back_theme()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
