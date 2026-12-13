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
  Heading,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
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
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Builds</Heading>
      <BuildRow label="Published" build={state.publishedBuild} />
      <BuildRow label="Previous" build={state.previousBuild} />
      {canWrite && state.previousBuild ? <Rollback /> : null}
    </Container>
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
          <Badge size="2xsmall" color={buildColor(build)}>
            {build.state}
          </Badge>
          <Text size="small" className="text-muted-foreground">
            {buildLabel(build)}
          </Text>
        </>
      ) : (
        <Text size="small" className="text-muted-foreground">
          None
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
      toast.success("Rolled back to the previous build")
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
          Roll back
        </Button>
      </div>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Roll back build</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              The previous build becomes live and the current one becomes the rollback target. Theme
              settings stay unchanged.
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
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="danger"
              isLoading={rollback.isPending}
              onClick={() => rollback.mutate()}
            >
              Roll back theme
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
