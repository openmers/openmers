import { Alert, Button, Container, Skeleton, StatusBadge, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { TextField } from "../messages/BlockFields"
import { BlocksPreview } from "../messages/BlocksPreview"
import { ContentFields, contentOf, type SavedContent, savedOf } from "../messages/ContentFields"
import { StartGallery } from "../messages/StartGallery"
import { useStarts } from "../messages/starts"
import { TemplateMenu } from "../messages/TemplateMenu"
import { TestSendButton } from "../messages/TestSendButton"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { AudienceField } from "./AudienceField"
import { DeleteButton, DuplicateButton, StopButton } from "./CampaignActions"
import { type Campaign, STATUS } from "./CampaignsPage"
import { QueueButton } from "./QueueButton"

/** Chooses what a new campaign starts from, then writes it; `group` is the customer group it is for. */
export function NewCampaignPage({ from, group }: { from?: string; group?: string }) {
  const canWrite = usePermissions().can("customers:write")
  const starts = useStarts()
  if (!canWrite) return <NotFound />
  if (starts.error) return <Alert variant="error">{toApiError(starts.error).message}</Alert>
  if (!starts.own) return <Skeleton className="h-96 w-full" />
  const start = from && starts.find(from)
  if (start) return <Editor key={from} campaign={null} start={start} group={group} />
  return (
    <SettingsPage title={m.new_campaign()} hint={m.you_can_change_everything_afterwards()} wide>
      <StartGallery starts={starts} to="/campaigns/new" group={group} />
    </SettingsPage>
  )
}

export function CampaignPage({ id }: { id: string }) {
  const query = useQuery({
    ...rpc.admin.campaigns.get.queryOptions({ input: { publicId: id } }),
    refetchInterval: ({ state }) => (state.data?.status === "queued" ? 15_000 : false),
  })
  const canWrite = usePermissions().can("customers:write")
  usePageTitle(query.data?.name)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const campaign = query.data
  if (campaign.status === "draft" && canWrite)
    return <Editor campaign={campaign} start={campaign} />
  return (
    <SettingsPage
      title={campaign.name}
      hint={<StatusBadge>{STATUS[campaign.status]}</StatusBadge>}
      wide
      action={
        canWrite ? (
          <>
            {campaign.status === "queued" || campaign.status === "scheduled" ? (
              <StopButton campaign={campaign} />
            ) : null}
            <DuplicateButton campaign={campaign} />
          </>
        ) : null
      }
    >
      <BlocksPreview content={campaign} />
    </SettingsPage>
  )
}

function Editor({
  campaign,
  start,
  group: startGroup = null,
}: {
  campaign: Campaign | null
  start: SavedContent
  group?: string | null
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [name, setName] = useState(campaign?.name ?? "")
  const [group, setGroup] = useState(campaign ? (campaign.group?.id ?? null) : startGroup)
  const [content, setContent] = useState(() => contentOf(start))
  const [dirty, setDirty] = useState(false)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const changed =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setDirty(true)
    }
  const saved = savedOf(content)
  const save = useMutation({
    mutationFn: () => {
      const { channel, ...said } = saved
      const input = { name: name.trim(), ...said, group }
      return campaign
        ? rpc.admin.campaigns.update({ publicId: campaign.publicId, ...input })
        : rpc.admin.campaigns.create({ channel, ...input })
    },
    onSuccess: async ({ publicId }) => {
      setDirty(false)
      toast.success(campaign ? m.campaign_saved() : m.campaign_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
      if (campaign) return
      const params = { campaignId: publicId }
      await navigate({ to: "/campaigns/$campaignId", params, ignoreBlocker: true })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }
  const complete =
    name.trim() !== "" && (content.channel === "whatsapp" || content.subject.trim() !== "")
  return (
    <SettingsPage
      title={campaign?.name ?? m.new_campaign()}
      wide
      action={
        <TemplateMenu content={saved} onPick={(next) => changed(setContent)(contentOf(next))} />
      }
    >
      <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-2">
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={save.isPending}>
          <Container className="flex flex-col gap-4">
            <TextField
              label={m.name()}
              value={name}
              maxLength={200}
              hint={m.not_shown_in_the_e_mail_it_names()}
              onChange={changed(setName)}
            />
            <AudienceField channel={content.channel} value={group} onChange={changed(setGroup)} />
          </Container>
          <ContentFields
            value={content}
            without="cart"
            sameChannel={campaign !== null}
            onChange={changed(setContent)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            {campaign ? <DeleteButton campaign={campaign} /> : null}
            <Button
              type="submit"
              variant={campaign && !dirty ? "secondary" : "primary"}
              isLoading={save.isPending}
              disabled={!complete || (campaign !== null && !dirty)}
            >
              {m.save()}
            </Button>
            {campaign ? (
              <>
                <TestSendButton
                  channel={campaign.channel}
                  disabled={dirty}
                  send={(phone) =>
                    rpc.admin.campaigns.testSend({ publicId: campaign.publicId, phone })
                  }
                />
                <QueueButton campaign={campaign} disabled={dirty} />
              </>
            ) : null}
          </div>
        </fieldset>
        <div className="xl:sticky xl:top-4">
          <BlocksPreview content={saved} />
        </div>
      </form>
    </SettingsPage>
  )
}
