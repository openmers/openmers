import {
  Alert,
  Button,
  Hint,
  Label,
  prompt,
  SkeletonCard,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  toast,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { type FormEvent, useMemo, useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { serverLabel } from "../../lib/serverText"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import type { PageDetail } from "../pages/pagesForm"
import { ExistingPageField } from "./ExistingPageField"
import { PolicyDisclaimer } from "./PolicyDisclaimer"
import { PolicyPreview } from "./PolicyPreview"
import { type Draft, PolicyText } from "./PolicyText"
import { type POLICIES, policyBlanks, sectionOf, type Template, unsetInStore } from "./policyRoles"

type Props = {
  kind: (typeof POLICIES)[number]
  automated: boolean
  page: PageDetail | null
  templates: Template[]
}

export function PolicyForm(props: Props) {
  const { kind, page, templates } = props
  const { role, label } = kind
  const navigate = useNavigate()
  const canWrite = usePermissions().can("pages:write")
  const langs = useShopLanguages()
  const [lang, setLang] = useState(langs[0] ?? "en")
  const [automated, setAutomated] = useState(props.automated)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  // the last language's list stays until the next one is here, so the form does not vanish in between
  const all = useQuery({
    ...rpc.admin.pages.policies.variables.queryOptions({ input: { lang } }),
    placeholderData: keepPreviousData,
  })
  const variables = useMemo(
    () =>
      all.data?.items
        .filter((item) => item.group === "shop" || kind.perOrder)
        .map((item) => ({ ...item, label: serverLabel(item.label), section: sectionOf(item) })),
    [all.data, kind.perOrder],
  )

  const template =
    templates.find((item) => lang.toLowerCase().startsWith(item.lang)) ??
    templates.find((item) => item.lang === "en")
  const written = (code: string): Draft => {
    const saved = page?.translations.find((item) => item.lang === code)
    return drafts[code] ?? { title: saved?.title ?? "", bodyMd: saved?.bodyMd ?? "" }
  }
  const draft = written(lang)
  const changed = automated !== props.automated || (!automated && Object.keys(drafts).length > 0)
  useUnsavedGuard(changed, m.what_you_changed_in_this_policy_has_not())
  const onDone = () => void navigate({ to: "/settings/policies", ignoreBlocker: true })

  const save = useMutation({
    mutationFn: async () => {
      if (automated) return rpc.admin.pages.policies.automate({ role })
      const edited = Object.keys(drafts)
      let version = page?.version
      for (const code of edited.length > 0 ? edited : [lang]) {
        const { title, bodyMd } = written(code)
        const saved = await rpc.admin.pages.policies.save({
          role,
          lang: code,
          title: title.trim(),
          bodyMd,
          version,
        })
        version = saved.version
      }
    },
    onSuccess: () => {
      toast.success(m.policy_published())
      onDone()
    },
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.pages.policies.remove({ role }),
    onSuccess: () => {
      toast.success(m.policy_removed())
      onDone()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const text = automated ? (template?.bodyMd ?? "") : draft.bodyMd
  const unset = unsetInStore(text, variables ?? [])
  const incomplete =
    !automated && Object.values(drafts).some((item) => !item.title.trim() || !item.bodyMd.trim())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const blanks = policyBlanks(text, unset)
    const go =
      blanks.length === 0 ||
      (await prompt({
        title: m.publish_with_open_blanks(),
        description: m.customers_would_find_these_empty({ blanks: blanks.join(", ") }),
        confirmText: m.publish_anyway(),
      }))
    if (go) save.mutate()
  }

  async function askRemove() {
    const ok = await prompt({
      title: m.remove_7({ label }),
      description: m.it_leaves_the_footer_and_the_checkout_the(),
      confirmText: m.remove_2(),
    })
    if (ok) remove.mutate()
  }

  if (!variables) return <SkeletonCard className="h-96" />
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      {role === "legal-notice" ? null : (
        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <div className="flex flex-col">
            <Label htmlFor="policy-automated">{m.use_automated_policy()}</Label>
            <Text size="small" className="text-muted-foreground">
              {m.keep_the_text_in_step_with_your_store()}
            </Text>
          </div>
          <Switch
            id="policy-automated"
            checked={automated}
            disabled={!canWrite}
            onCheckedChange={setAutomated}
          />
        </div>
      )}
      {langs.length > 1 ? (
        <Tabs value={lang} onValueChange={setLang}>
          <TabsList>
            {langs.map((code) => (
              <TabsTrigger key={code} value={code}>
                <LanguageLabel code={code} />
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}
      {automated ? (
        <>
          <PolicyPreview key={lang} html={template?.previewHtml ?? ""} variables={variables} />
          <div className="flex">
            <PolicyDisclaimer />
          </div>
        </>
      ) : (
        <PolicyText
          key={lang}
          draft={draft}
          template={template}
          variables={variables}
          disabled={!canWrite}
          onChange={(patch) => setDrafts((old) => ({ ...old, [lang]: { ...draft, ...patch } }))}
        />
      )}
      {unset.length > 0 ? (
        <div className="flex flex-col gap-1">
          <Hint variant="error">
            {m.not_set_in_your_store_yet({
              unset: unset.map((item) => item.label).join(", "),
            })}
          </Hint>
          <Link to="/settings/store" target="_blank" className="text-link text-sm">
            {m.edit_store_details()}
          </Link>
        </div>
      ) : null}
      {canWrite && !page && !automated ? <ExistingPageField role={role} /> : null}
      <div className="flex justify-end gap-2">
        {canWrite && page ? (
          <Button
            type="button"
            variant="transparent"
            className="me-auto"
            isLoading={remove.isPending}
            onClick={askRemove}
          >
            <Trash2 aria-hidden />
            {m.remove_2()}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          onClick={() => void navigate({ to: "/settings/policies" })}
        >
          {m.cancel()}
        </Button>
        {canWrite ? (
          <Button type="submit" isLoading={save.isPending} disabled={!changed || incomplete}>
            {m.save()}
          </Button>
        ) : null}
      </div>
    </form>
  )
}
