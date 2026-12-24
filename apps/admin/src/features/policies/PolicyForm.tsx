import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  prompt,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { RichTextEditor } from "../../components/RichTextEditor"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, mergeLangs, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { renderContent } from "../pages/markdown"
import type { PageDetail } from "../pages/pagesForm"
import { ExistingPageField } from "./ExistingPageField"
import { openBlanks, type POLICIES } from "./policyRoles"

type Template = Awaited<ReturnType<typeof rpc.admin.pages.legalTemplates>>[number]
type Draft = { title: string; bodyMd: string }

export function PolicyForm({
  kind: { role, label, hint },
  page,
  templates,
}: {
  kind: (typeof POLICIES)[number]
  page: PageDetail | null
  templates: Template[]
}) {
  const navigate = useNavigate()
  const canWrite = usePermissions().can("pages:write")
  const languages = useShopLanguages()
  const langs = mergeLangs(page?.translations ?? [], languages)
  const [lang, setLang] = useState(langs[0] ?? "en")
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [version, setVersion] = useState(page?.version)
  const saved = page?.translations.find((item) => item.lang === lang)
  const { title, bodyMd } = drafts[lang] ?? {
    title: saved?.title ?? "",
    bodyMd: saved?.bodyMd ?? "",
  }
  const change = (patch: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [lang]: { title, bodyMd, ...patch } }))
  const template =
    templates.find((item) => lang.toLowerCase().startsWith(item.lang)) ??
    templates.find((item) => item.lang === "en")
  const blanks = openBlanks(bodyMd)

  const save = useMutation({
    mutationFn: () =>
      rpc.admin.pages.policies.save({ role, lang, title: title.trim(), bodyMd, version }),
    onSuccess: (result) => {
      toast.success("Policy published")
      setVersion(result.version)
    },
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.pages.policies.remove({ role }),
    onSuccess: () => {
      toast.success("Policy removed")
      void navigate({ to: "/settings/policies" })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  async function insertTemplate() {
    if (!template) return
    const replace =
      !bodyMd.trim() ||
      (await prompt({
        title: "Replace this text?",
        description: "The starting text takes the place of what is written here.",
        confirmText: "Replace",
      }))
    if (replace) change({ title: template.title, bodyMd: renderContent(template.bodyMd) })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const go =
      blanks.length === 0 ||
      (await prompt({
        title: "Publish with open blanks?",
        description: `Customers would read these as they are: ${blanks.join(", ")}`,
        confirmText: "Publish anyway",
      }))
    if (go) save.mutate()
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h1">{label}</Heading>
        <Text size="small" className="text-muted-foreground">
          {hint}
        </Text>
      </div>
      <Container>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
          {langs.length > 1 ? (
            <Tabs value={lang} onValueChange={setLang}>
              <TabsList>
                {langs.map((code) => (
                  <TabsTrigger key={code} value={code}>
                    {languageName(code)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="policy-title">Title</Label>
            <Input
              id="policy-title"
              maxLength={300}
              value={title}
              disabled={!canWrite}
              onChange={(event) => change({ title: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <Label>Text</Label>
              {canWrite && template ? (
                <Button type="button" size="small" variant="secondary" onClick={insertTemplate}>
                  Insert template
                </Button>
              ) : null}
            </div>
            <RichTextEditor
              key={lang}
              value={renderContent(bodyMd)}
              placeholder="Write the policy or insert the template"
              disabled={!canWrite}
              onChange={(html) => change({ bodyMd: html })}
            />
            {blanks.length > 0 ? (
              <Hint variant="error">Still to fill in: {blanks.join(", ")}</Hint>
            ) : (
              <Hint>
                The template takes your company name, address and e-mail from the settings. It is
                not legal advice; have the text checked.
              </Hint>
            )}
          </div>
          {canWrite ? (
            <div className="flex justify-end gap-2">
              {page ? (
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={remove.isPending}
                  onClick={async () => {
                    const ok = await prompt({
                      title: `Remove “${label}”?`,
                      description:
                        "It leaves the footer and the checkout. The text stays under Pages, where you can unpublish or delete it.",
                      confirmText: "Remove",
                    })
                    if (ok) remove.mutate()
                  }}
                >
                  Remove
                </Button>
              ) : null}
              <Button
                type="submit"
                isLoading={save.isPending}
                disabled={!title.trim() || !bodyMd.trim()}
              >
                Publish
              </Button>
            </div>
          ) : null}
        </form>
      </Container>
      {canWrite && !page ? <ExistingPageField role={role} /> : null}
    </div>
  )
}
