import { Alert, Button, Hint, Input, Label, prompt, SkeletonPage, toast } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { CampaignResults } from "./CampaignResults"
import { type LinkRow, MarketingLinks } from "./MarketingLinks"

type Campaign = Awaited<ReturnType<typeof rpc.admin.marketing.get>>
type Values = { name: string; code: string; also: string; links: LinkRow[] }

/** One campaign, or a new one that counts `code` from the start. */
export function MarketingCampaignPage({ id, code }: { id?: string; code?: string }) {
  const canWrite = usePermissions().can("promotions:write")
  const query = useQuery({
    ...rpc.admin.marketing.get.queryOptions({ input: { publicId: id ?? "" } }),
    enabled: id !== undefined,
  })
  if (!id) return canWrite ? <CampaignForm code={code} /> : <NotFound />
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonPage />
  // Keyed by its links: a new one shows its address and QR code once it is saved.
  const saved = query.data.links.map((link) => link.code).join()
  return <CampaignForm key={saved} campaign={query.data} />
}

const start = (campaign?: Campaign, code = ""): Values => ({
  name: campaign?.name ?? code,
  code,
  also: campaign?.also.join(", ") ?? "",
  links: campaign
    ? campaign.links.map((link) => ({ ...link, key: link.code }))
    : code
      ? []
      : [{ key: "first", path: "/", source: "" }],
})

function CampaignForm({ campaign, code }: { campaign?: Campaign; code?: string }) {
  const canWrite = usePermissions().can("promotions:write")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [initial, setInitial] = useState(() => start(campaign, code))
  const [values, setValues] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const change = (part: Partial<Values>) => setValues((current) => ({ ...current, ...part }))
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.marketing.key() })
  const onError = (failure: unknown) => setError(toApiError(failure).message)

  const save = useMutation({
    mutationFn: (sent: Values) => {
      const fields = {
        name: sent.name,
        also: sent.also.split(",").flatMap((name) => name.trim() || []),
        links: sent.links.map(({ code: known, path, source }) => ({ code: known, path, source })),
      }
      return campaign
        ? rpc.admin.marketing.update({ publicId: campaign.publicId, ...fields })
        : rpc.admin.marketing.create({ ...fields, code: sent.code })
    },
    onSuccess: ({ publicId }, sent) => {
      toast.success(m.marketing_campaign_saved())
      setError(null)
      setInitial(sent)
      void refresh()
      if (!campaign) {
        const params = { campaignId: publicId }
        void navigate({ to: "/marketing/$campaignId", params, ignoreBlocker: true })
      }
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: (publicId: string) => rpc.admin.marketing.delete({ publicId }),
    onSuccess: async () => {
      toast.success(m.marketing_campaign_deleted())
      await navigate({ to: "/marketing", ignoreBlocker: true })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.marketing.report.key() })
    },
    onError,
  })

  return (
    <>
      <SettingsForm
        title={campaign?.name ?? m.new_marketing_campaign()}
        hint={campaign ? undefined : m.marketing_campaigns_hint()}
        closeTo="/marketing"
        canSave={canWrite}
        dirty={JSON.stringify(values) !== JSON.stringify(initial)}
        isPending={save.isPending}
        saveDisabled={values.name.trim() === "" || (Boolean(campaign) && values === initial)}
        noValidate
        onSave={() => save.mutate(values)}
        extra={
          campaign ? (
            <Button
              type="button"
              variant="danger"
              disabled={remove.isPending}
              onClick={async () => {
                const title = m.delete_2({ name: campaign.name })
                const description = m.delete_marketing_campaign_hint()
                if (await prompt({ title, description, confirmText: m.delete() })) {
                  remove.mutate(campaign.publicId)
                }
              }}
            >
              <Trash2 aria-hidden />
              {m.delete()}
            </Button>
          ) : null
        }
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="flex max-w-lg flex-col gap-1">
          <Label htmlFor="campaign-name">{m.name()}</Label>
          <Input
            id="campaign-name"
            maxLength={200}
            value={values.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </div>
        <MarketingLinks value={values.links} onChange={(links) => change({ links })} />
        <div className="flex max-w-lg flex-col gap-1">
          <Label htmlFor="campaign-code">{m.name_in_links()}</Label>
          <Input
            id="campaign-code"
            maxLength={100}
            value={campaign?.code ?? values.code}
            disabled={Boolean(campaign)}
            placeholder={m.made_from_the_name()}
            aria-describedby="campaign-code-hint"
            onChange={(event) => change({ code: event.target.value })}
          />
          <Hint id="campaign-code-hint">{m.name_in_links_hint()}</Hint>
        </div>
        <div className="flex max-w-lg flex-col gap-1">
          <Label htmlFor="campaign-also">{m.other_names_counted()}</Label>
          <Input
            id="campaign-also"
            value={values.also}
            placeholder={m.optional()}
            aria-describedby="campaign-also-hint"
            onChange={(event) => change({ also: event.target.value })}
          />
          <Hint id="campaign-also-hint">{m.other_names_counted_hint()}</Hint>
        </div>
      </SettingsForm>
      {campaign ? <CampaignResults publicId={campaign.publicId} /> : null}
    </>
  )
}
