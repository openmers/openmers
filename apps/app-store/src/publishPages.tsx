import {
  Alert,
  Button,
  buttonVariants,
  Container,
  cn,
  Heading,
  Hint,
  Input,
  Label,
  Text,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { Page } from "./pages"
import { PUBLISH_WORDS } from "./publishWords"
import type { Repository } from "./repository"
import { publishPath } from "./signIn"
import type { OpenRequest } from "./submit"
import type { Lang } from "./words"

const link = "text-sm text-link hover:underline"

function PublishPage({ lang, children }: { lang: Lang; children: ReactNode }) {
  const words = PUBLISH_WORDS[lang]
  return (
    <Page lang={lang} title={words.title} about={words.lead} at={publishPath}>
      <div className="flex flex-col gap-2">
        <Heading>{words.title}</Heading>
        <Text className="text-muted-foreground">{words.lead}</Text>
      </div>
      {children}
    </Page>
  )
}

/** Before signing in; `on` is false on a copy of the site without GitHub's keys. */
export function WelcomePage(props: { lang: Lang; on: boolean; failed: boolean }) {
  const words = PUBLISH_WORDS[props.lang]
  return (
    <PublishPage lang={props.lang}>
      {props.failed ? <Alert variant="error">{words.failed}</Alert> : null}
      {props.on ? (
        <>
          <a
            href={`${publishPath(props.lang)}/start`}
            className={cn(buttonVariants(), "self-start")}
          >
            {words.connect}
          </a>
          <Text size="small" className="text-muted-foreground">
            {words.needs}
          </Text>
        </>
      ) : (
        <Alert variant="info">{words.off}</Alert>
      )}
    </PublishPage>
  )
}

export function RepositoriesPage(props: {
  lang: Lang
  login: string
  installUrl: string
  repositories: Repository[]
  waiting: OpenRequest[]
  sent: boolean
}) {
  const { lang, repositories, waiting } = props
  const words = PUBLISH_WORDS[lang]
  const base = publishPath(lang)
  return (
    <PublishPage lang={lang}>
      {props.sent ? <Alert variant="success">{words.sent}</Alert> : null}
      <form method="post" action={`${base}/out`} className="flex items-center gap-3">
        <Text size="small">{`${words.signedIn} ${props.login}`}</Text>
        <Button type="submit" size="small" variant="transparent">
          {words.signOut}
        </Button>
      </form>
      {waiting.length > 0 ? (
        <Container className="flex flex-col gap-3">
          <Heading level="h2">{words.waiting}</Heading>
          {waiting.map((request) => (
            <a key={request.number} href={request.html_url} className={link}>
              {request.title}
            </a>
          ))}
        </Container>
      ) : null}
      <Container className="flex flex-col gap-3">
        <Heading level="h2">{words.repositories}</Heading>
        {repositories.length === 0 ? <Text size="small">{words.none}</Text> : null}
        <ul className="flex flex-col divide-y">
          {repositories.map((repository) => (
            <li key={repository.full_name} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-56 flex-1">
                <Text weight="plus">{repository.full_name}</Text>
                {repository.private ? (
                  <Text size="small" className="text-muted-foreground">
                    {words.isPrivate}
                  </Text>
                ) : null}
              </div>
              {repository.private ? null : (
                <a
                  href={`${base}/${repository.full_name}`}
                  aria-label={`${words.continue}: ${repository.full_name}`}
                  className={buttonVariants({ size: "small", variant: "secondary" })}
                >
                  {words.continue}
                </a>
              )}
            </li>
          ))}
        </ul>
        <a
          href={props.installUrl}
          className={cn(buttonVariants({ variant: "secondary" }), "self-start")}
        >
          {words.choose}
        </a>
      </Container>
    </PublishPage>
  )
}

export function MessagePage({ lang, text }: { lang: Lang; text: string }) {
  return (
    <PublishPage lang={lang}>
      <Alert variant="error">{text}</Alert>
      <a href={publishPath(lang)} className={link}>
        {PUBLISH_WORDS[lang].back}
      </a>
    </PublishPage>
  )
}

/** A repository with several apps: one of them is sent at a time. */
export function FoldersPage(props: { lang: Lang; repository: string; folders: string[] }) {
  const words = PUBLISH_WORDS[props.lang]
  return (
    <PublishPage lang={props.lang}>
      <Container className="flex flex-col gap-3">
        <Heading level="h2">{words.which}</Heading>
        {props.folders.map((folder) => (
          <a
            key={folder}
            href={`${publishPath(props.lang)}/${props.repository}?folder=${encodeURIComponent(folder)}`}
            className={link}
          >
            {folder || words.root}
          </a>
        ))}
      </Container>
    </PublishPage>
  )
}

export type FormValues = {
  key: string
  version: string
  license: string
  aboutEn: string
  aboutTr: string
}

export function SendPage(props: {
  lang: Lang
  repository: string
  folder: string
  name: string
  permissions: string[]
  services: string[]
  /** Version in the store now, when this is an update. */
  current: string | null
  values: FormValues
  problem?: string
}) {
  const { lang, values, current } = props
  const words = PUBLISH_WORDS[lang]
  const field = (id: keyof FormValues, label: string, hint?: string, optional = false) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        defaultValue={values[id]}
        required={!optional}
        maxLength={id.startsWith("about") ? 500 : 40}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint ? <Hint id={`${id}-hint`}>{hint}</Hint> : null}
    </div>
  )
  return (
    <PublishPage lang={lang}>
      {props.problem ? <Alert variant="error">{props.problem}</Alert> : null}
      <form method="post" action={`${publishPath(lang)}/send`} className="flex flex-col gap-4">
        <input type="hidden" name="repository" value={props.repository} />
        <input type="hidden" name="folder" value={props.folder} />
        <Container className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Heading level="h2">{props.name}</Heading>
            <Text size="small" className="text-muted-foreground">
              {[props.repository, props.folder].filter(Boolean).join("/")}
            </Text>
            <Text size="small">
              {`${words.rights}: ${props.permissions.join(", ") || words.nothing}`}
            </Text>
            <Text size="small">
              {`${words.services}: ${props.services.join(", ") || words.nothing}`}
            </Text>
          </div>
          {field("key", words.key, words.keyHint)}
          {field("version", words.version, current ? words.versionHint(current) : undefined)}
          {field("license", words.license)}
          {field("aboutEn", words.aboutEn, words.aboutHint)}
          {field("aboutTr", words.aboutTr, words.aboutHint, true)}
        </Container>
        <Text size="small" className="text-muted-foreground">
          {words.public}
        </Text>
        <div className="flex items-center gap-3">
          <Button type="submit">{words.send}</Button>
          <a href={publishPath(lang)} className={link}>
            {words.back}
          </a>
        </div>
      </form>
    </PublishPage>
  )
}
