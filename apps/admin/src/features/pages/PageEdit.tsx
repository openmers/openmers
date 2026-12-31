import { Alert, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { filledTranslations, mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { sameChannels } from "../channels/channelIds"
import { RecordFieldsCard } from "../customFields/RecordFieldsCard"
import { usePageTitle } from "../shell/usePageTitle"
import { DuplicatePageButton } from "./DuplicatePageButton"
import { PageDelete } from "./PageDelete"
import { PageForm } from "./PageForm"
import {
  buildPageUpdate,
  type PageDetail,
  type PageErrors,
  type PageFormValues,
  toPageValues,
} from "./pagesForm"

export function PageEdit({ publicId }: { publicId: string }) {
  const query = useQuery(rpc.admin.pages.get.queryOptions({ input: { publicId } }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return <EditForm key={query.data.publicId} page={query.data} />
}

/** Edits fields, translations and channels of one page. */
function EditForm({ page }: { page: PageDetail }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("pages:write")
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })

  const [base, setBase] = useState(page)
  const languages = useShopLanguages()
  const [values, setValues] = useState<PageFormValues>(() => toPageValues(page, languages))
  const [channelIds, setChannelIds] = useState<string[]>(() => [...page.channelIds])
  const [errors, setErrors] = useState<PageErrors>({})
  usePageTitle(mainTranslation(values.translations, languages)?.title || base.publicId)

  const save = useMutation({
    mutationFn: async () => {
      const { input, errors: found } = buildPageUpdate(base, values)
      if (Object.keys(found).length > 0) throw Object.assign(new Error("invalid"), { found })
      const result = await rpc.admin.pages.update(input)
      // The update is committed even if setChannels fails, so a retry must send the new version.
      setBase((current) => ({ ...current, version: result.version }))
      if (canReadChannels && !sameChannels(channelIds, base.channelIds)) {
        await rpc.admin.pages.setChannels({ publicId: result.publicId, channelIds })
      }
      return result
    },
    onSuccess: (result) => {
      toast.success(m.page_saved())
      setBase((current) => ({
        ...current,
        version: result.version,
        status: values.status,
        robots: values.robots || null,
        channelIds,
        translations: filledTranslations(values.translations, current.translations).map((item) => ({
          lang: item.lang,
          title: item.title.trim(),
          slug: item.slug.trim(),
          bodyMd: item.bodyMd,
          seoTitle: item.seoTitle || null,
          seoDescription: item.seoDescription || null,
        })),
      }))
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.pages.get.key({ input: { publicId: result.publicId } }),
      })
    },
    onError: (error) => {
      const found = (error as { found?: PageErrors }).found
      setErrors(found ?? { form: toApiError(error).message })
    },
  })

  return (
    <PageForm
      mode="edit"
      values={values}
      errors={errors}
      canSave={canSave}
      pending={save.isPending}
      channels={canReadChannels ? channels.data : undefined}
      channelIds={channelIds}
      onChannelChange={setChannelIds}
      onChange={setValues}
      onSubmit={() => save.mutate()}
      mainExtra={<RecordFieldsCard entity="page" id={base.publicId} canWrite={canSave} />}
      header={
        <Container className="flex flex-wrap items-center justify-between gap-3">
          <Heading level="h1">
            {mainTranslation(values.translations, languages)?.title || base.publicId}
          </Heading>
          {canSave ? (
            <div className="flex items-center gap-2">
              <DuplicatePageButton publicId={base.publicId} />
              <PageDelete publicId={base.publicId} version={base.version} />
            </div>
          ) : null}
        </Container>
      }
    />
  )
}
