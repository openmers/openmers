import type { CatalogApp } from "@openmers/contract/appCatalog"
import {
  Alert,
  APP_SIGNS,
  AppIcon,
  Badge,
  Button,
  buttonVariants,
  Container,
  cn,
  Heading,
  Input,
  Text,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { publishPath } from "./signIn"
import { type Lang, WORDS } from "./words"

const home = (lang: Lang) => (lang === "en" ? "/" : `/${lang}`)
const pathOf = (lang: Lang, key: string) => (lang === "en" ? `/${key}` : `/${lang}/${key}`)

/** The whole document; `at` is the same page in another language. */
export function Page(props: {
  lang: Lang
  title: string
  about: string
  at: (lang: Lang) => string
  children: ReactNode
}) {
  const { lang, title, about, at } = props
  const other: Lang = lang === "en" ? "tr" : "en"
  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${title} · Openmers`}</title>
        <meta name="description" content={about} />
        <link rel="icon" type="image/png" href="/logo.png" />
        <link rel="alternate" hrefLang={other} href={at(other)} />
        <link rel="stylesheet" href="/assets/style.css" />
      </head>
      <body className="bg-background text-foreground">
        <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-4 py-6">
          <header className="flex flex-wrap items-center gap-3">
            <a href={home(lang)} className="flex items-center gap-2 font-medium">
              <img src="/logo.png" alt="" className="size-7" />
              Openmers Apps
            </a>
            <nav className="ms-auto flex items-center gap-4 text-sm">
              <a href={publishPath(lang)} className="text-link hover:underline">
                {WORDS[lang].publish}
              </a>
              <a href={at(other)} hrefLang={other} className="text-link hover:underline">
                {other === "tr" ? "Türkçe" : "English"}
              </a>
            </nav>
          </header>
          <main className="flex flex-col gap-6">{props.children}</main>
        </div>
      </body>
    </html>
  )
}

const textOf = (app: CatalogApp, lang: Lang) => app.about[lang] ?? app.about.en ?? ""

const Icon = ({ app, className }: { app: CatalogApp; className?: string }) => (
  <AppIcon icon={APP_SIGNS[app.icon.glyph]} color={app.icon.color} className={className} />
)

export function StorePage({ apps, lang, q }: { apps: CatalogApp[]; lang: Lang; q: string }) {
  const words = WORDS[lang]
  const wanted = q.toLocaleLowerCase(lang)
  const found = apps.filter((app) =>
    `${app.name} ${textOf(app, lang)} ${app.publisher}`.toLocaleLowerCase(lang).includes(wanted),
  )
  return (
    <Page lang={lang} title={words.title} about={words.lead} at={home}>
      <div className="flex flex-col gap-2">
        <Heading>{words.title}</Heading>
        <Text className="text-muted-foreground">{words.lead}</Text>
      </div>
      <form action={home(lang)} className="flex max-w-md gap-2">
        <Input name="q" type="search" defaultValue={q} aria-label={words.search} />
        <Button type="submit" variant="secondary">
          {words.find}
        </Button>
      </form>
      {found.length === 0 ? <Text>{words.none}</Text> : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {found.map((app) => (
          <li key={app.key}>
            <a href={pathOf(lang, app.key)} className="block h-full">
              <Container className="flex h-full flex-col gap-3">
                <div className="flex items-center gap-3">
                  <Icon app={app} className="size-12" />
                  <div className="min-w-0">
                    <Heading level="h2">{app.name}</Heading>
                    <Text size="small" className="text-muted-foreground">
                      {app.publisher}
                    </Text>
                  </div>
                </div>
                <Text size="small">{textOf(app, lang)}</Text>
              </Container>
            </a>
          </li>
        ))}
      </ul>
    </Page>
  )
}

export function AppPage({ app, lang }: { app: CatalogApp; lang: Lang }) {
  const words = WORDS[lang]
  const facts = [
    [words.by, app.publisher],
    [words.version, app.version],
    [words.license, app.license],
  ]
  return (
    <Page
      lang={lang}
      title={app.name}
      about={textOf(app, lang)}
      at={(other) => pathOf(other, app.key)}
    >
      <a href={home(lang)} className="text-sm text-link hover:underline">
        {words.all}
      </a>
      <div className="flex items-start gap-4">
        <Icon app={app} className="size-16" />
        <div className="flex flex-col gap-2">
          <Heading>{app.name}</Heading>
          <Text>{textOf(app, lang)}</Text>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {facts.map(([name, value]) => (
              <div key={name} className="flex gap-1">
                <dt className="text-muted-foreground">{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {app.withdrawn ? (
        <Alert variant="error">{`${words.withdrawn} ${app.withdrawn}`}</Alert>
      ) : (
        <Container className="flex flex-col gap-3">
          <Heading level="h2">{words.howTo}</Heading>
          <ol className="flex list-decimal flex-col gap-1 ps-5 text-sm">
            {words.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </Container>
      )}
      <Container className="flex flex-col gap-3">
        <Heading level="h2">{words.rights}</Heading>
        <Names names={app.permissions} none={words.noRights} />
        <Heading level="h2">{words.services}</Heading>
        <Names names={app.services} none={words.noServices} />
      </Container>
      <a href={app.source} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
        {words.source}
      </a>
    </Page>
  )
}

function Names({ names, none }: { names: string[]; none: string }) {
  if (names.length === 0) return <Text size="small">{none}</Text>
  return (
    <div className="flex flex-wrap gap-2">
      {names.map((name) => (
        <Badge key={name}>{name}</Badge>
      ))}
    </div>
  )
}

export function MessagePage({ lang, text }: { lang: Lang; text: string }) {
  return (
    <Page lang={lang} title={WORDS[lang].title} about={text} at={home}>
      <Heading>{text}</Heading>
      <a href={home(lang)} className="text-sm text-link hover:underline">
        {WORDS[lang].all}
      </a>
    </Page>
  )
}
