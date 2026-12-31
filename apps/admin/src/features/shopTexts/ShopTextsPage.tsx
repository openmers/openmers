import {
  Alert,
  Button,
  Container,
  Input,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@openmers/ui"
import { Search } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type ShopText = Awaited<ReturnType<typeof rpc.admin.store.texts.list>>["items"][number]

const KINDS: Record<ShopText["kind"], string> = {
  menu: m.menus(),
  shipping: m.shipping(),
  pickup: m.pickup(),
  payment: m.payments(),
  market: m.markets(),
  product: m.products(),
  closed: m.close_the_store(),
  offer: m.offers_title(),
}

/** Short shop texts with no language tabs of their own, in each of the shop's other languages. */
export function ShopTextsPage({ lang: wanted }: { lang?: string }) {
  const [main = "en", ...others] = useShopLanguages()
  const query = useQuery(rpc.admin.store.texts.list.queryOptions())
  const items = query.data?.items ?? []
  const missing = (lang: string) => items.filter((item) => !item.translations[lang]).length

  return (
    <SettingsPage
      title={m.translations()}
      hint={m.shop_texts_hint({ language: languageName(main) })}
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-40" />
      ) : others.length === 0 ? (
        <Alert variant="info">{m.shop_texts_one_language()}</Alert>
      ) : items.length === 0 ? (
        <EmptyCard icon={Search} title={m.nothing_found()} />
      ) : (
        <Container>
          <Tabs defaultValue={others.find((lang) => lang === wanted) ?? others[0]}>
            <TabsList aria-label={m.language()}>
              {others.map((lang) => (
                <TabsTrigger key={lang} value={lang}>
                  <LanguageLabel code={lang} />
                  {missing(lang) > 0 ? ` (${missing(lang)})` : null}
                </TabsTrigger>
              ))}
            </TabsList>
            {others.map((lang) => (
              <TabsContent key={lang} value={lang}>
                <LanguageForm lang={lang} items={items} />
              </TabsContent>
            ))}
          </Tabs>
        </Container>
      )}
    </SettingsPage>
  )
}

function LanguageForm({ lang, items }: { lang: string; items: ShopText[] }) {
  const queryClient = useQueryClient()
  const canSave = usePermissions().can("settings:write")
  // Only what was typed since the last save.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.store.texts.save({
        lang,
        items: Object.entries(typed).map(([text, translation]) => ({ text, translation })),
      }),
    onSuccess: (next) => {
      toast.success(m.shop_texts_saved())
      setTyped({})
      queryClient.setQueryData(rpc.admin.store.texts.list.queryOptions().queryKey, next)
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.used_in()}</TableHeaderCell>
            <TableHeaderCell>{m.shop_texts_original()}</TableHeaderCell>
            <TableHeaderCell>{languageName(lang)}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map(({ kind, text, translations }) => (
            <TableRow key={text}>
              <TableCell className="text-muted-foreground">{KINDS[kind]}</TableCell>
              <TableCell className="whitespace-normal">
                <bdi>{text}</bdi>
              </TableCell>
              <TableCell>
                <Input
                  dir="auto"
                  lang={lang}
                  maxLength={500}
                  aria-label={`${text}, ${languageName(lang)}`}
                  placeholder={text}
                  disabled={!canSave}
                  value={typed[text] ?? translations[lang] ?? ""}
                  onChange={(event) => setTyped({ ...typed, [text]: event.target.value })}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {canSave ? (
        <Button
          type="submit"
          size="small"
          className="self-start"
          disabled={Object.keys(typed).length === 0}
          isLoading={save.isPending}
        >
          {m.save()}
        </Button>
      ) : null}
    </form>
  )
}
