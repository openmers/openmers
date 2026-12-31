import {
  Alert,
  Button,
  buttonVariants,
  Container,
  Heading,
  Input,
  SkeletonCard,
  StatusBadge,
  Text,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { permissionsLabel } from "../apps/appsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { appStoreError } from "./appStoreError"
import { StoreAppIcon } from "./StoreAppIcon"

type CatalogApp = Awaited<ReturnType<typeof rpc.admin.storeApps.catalog>>["items"][number]

const aboutOf = ({ about }: CatalogApp) => about[getLocale()] ?? about.en ?? ""

/** Checked apps by others; adding one opens a draft that is reviewed and applied like any other. */
export function AppStorePage() {
  usePageTitle(m.app_store())
  const [search, setSearch] = useState("")
  const catalog = useQuery(rpc.admin.storeApps.catalog.queryOptions())
  const own = useQuery(rpc.admin.storeApps.list.queryOptions())
  const added = new Set(own.data?.items.flatMap(({ source }) => (source ? [source.app] : [])))
  const wanted = search.trim().toLocaleLowerCase(getLocale())
  const found = catalog.data?.items.filter((app) =>
    `${app.name} ${aboutOf(app)} ${app.publisher}`.toLocaleLowerCase(getLocale()).includes(wanted),
  )
  return (
    <SettingsPage title={m.app_store()} hint={m.app_store_hint()}>
      <Input
        type="search"
        aria-label={m.search_apps()}
        placeholder={m.search_apps()}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {catalog.error ? <Alert variant="error">{appStoreError(catalog.error)}</Alert> : null}
      {catalog.isPending ? <SkeletonCard className="h-48" /> : null}
      {found?.length === 0 ? <Text>{m.no_app_fits()}</Text> : null}
      <ul className="grid gap-4 sm:grid-cols-2">
        {found?.map((app) => (
          <li key={app.key}>
            <AppCard app={app} added={added.has(app.key)} />
          </li>
        ))}
      </ul>
    </SettingsPage>
  )
}

function AppCard({ app, added }: { app: CatalogApp; added: boolean }) {
  return (
    <Container className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-3">
        <StoreAppIcon icon={app.icon} className="size-12" />
        <div className="flex min-w-0 flex-col">
          <Heading level="h2">{app.name}</Heading>
          <Text size="small" className="text-muted-foreground">
            {m.by_publisher({ publisher: app.publisher, version: app.version })}
          </Text>
        </div>
      </div>
      <Text size="small">{aboutOf(app)}</Text>
      <Text size="small" className="text-muted-foreground">
        {m.may_use({ permissions: permissionsLabel(app.permissions) })}
      </Text>
      {app.services.length > 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.sends_data_to({ hosts: app.services.join(", ") })}
        </Text>
      ) : null}
      <div className="mt-auto flex justify-end">
        {added ? (
          <StatusBadge color="green">{m.already_added()}</StatusBadge>
        ) : (
          <AddFromStore app={app} />
        )}
      </div>
    </Container>
  )
}

function AddFromStore({ app }: { app: CatalogApp }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const add = useMutation({
    mutationFn: () => rpc.admin.storeApps.drafts.fromStore({ app: app.key }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      void navigate({ to: "/settings/apps/drafts/$draftId", params: { draftId: id } })
    },
  })
  if (!canGlobal("apps:write")) return null
  return (
    <div className="flex flex-col items-end gap-2">
      {add.error ? <Alert variant="error">{appStoreError(add.error)}</Alert> : null}
      <Button
        type="button"
        size="small"
        aria-label={m.add_named({ name: app.name })}
        isLoading={add.isPending}
        onClick={() => add.mutate()}
      >
        <Plus aria-hidden />
        {m.add_2()}
      </Button>
    </div>
  )
}

/** The way into the store from the list of the shop's own apps. */
export const AppStoreLink = () => (
  <Link to="/settings/apps/store" className={buttonVariants()}>
    {m.app_store()}
  </Link>
)
