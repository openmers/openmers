import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { serverErrorMessage } from "../apps/appsForm"

/** Earlier versions of an app; going back opens a draft that is reviewed like any other. */
export function VersionHistory({ app }: { app: { key: string; currentVersion: number | null } }) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const versions = useQuery({
    ...rpc.admin.storeApps.versions.queryOptions({ input: { key: app.key } }),
    enabled: open,
  })
  const restore = useMutation({
    mutationFn: (version: number) => rpc.admin.storeApps.drafts.create({ key: app.key, version }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId: id } })
    },
    onError: (error) => toast.error(serverErrorMessage(error)),
  })
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button type="button" size="small" variant="transparent">
          Versions
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Versions</DrawerTitle>
          <DrawerDescription>
            Going back opens a draft with the older files; the app's data stays as it is.
          </DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="flex flex-col divide-y">
            {versions.data?.items.map(({ number, createdAt }) => (
              <li key={number} className="flex items-center justify-between gap-2 py-3">
                <Text size="small">
                  Version {number}, {formatDate(createdAt)}
                </Text>
                {number === app.currentVersion ? (
                  <Text size="small" className="text-muted-foreground">
                    Live
                  </Text>
                ) : (
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    disabled={restore.isPending}
                    onClick={() => restore.mutate(number)}
                  >
                    Go back to this
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}
