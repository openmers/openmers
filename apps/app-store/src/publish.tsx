import {
  type CatalogApp,
  isNewer,
  LISTING_FILE,
  listingSchema,
} from "@openmers/contract/appCatalog"
import type { ReactElement } from "react"
import { readManifest } from "./catalog"
import { type Bot, botToken, github, type Load } from "./github"
import {
  FoldersPage,
  type FormValues,
  MessagePage,
  RepositoriesPage,
  SendPage,
  WelcomePage,
} from "./publishPages"
import { PUBLISH_WORDS } from "./publishWords"
import {
  type AppFolder,
  findRepository,
  listRepositories,
  MAX_APP_BYTES,
  type Repository,
  readApps,
  readDraftListing,
} from "./repository"
import { createSealer } from "./session"
import {
  finishSignIn,
  publishPath,
  readUser,
  type SignInConfig,
  signOut,
  startSignIn,
  type User,
} from "./signIn"
import { openRequests, STORE_REPO, submitApp } from "./submit"
import type { Lang } from "./words"

export type PublishConfig = SignInConfig & { slug: string; bot: Bot; sessionSecret: string }

export type PublishRequest = {
  request: Request
  lang: Lang
  /** What follows `/publish` in the address. */
  path: string[]
  now: number
  apps: CatalogApp[]
}
type Answer = (body: ReactElement, status?: number) => Response
type Visit = PublishRequest & { user: User; load: Load; bot: Bot; page: Answer }

const see = (to: string) =>
  new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } })

async function chosen({ load, user, lang, page }: Visit, name: string, folder: string | null) {
  const words = PUBLISH_WORDS[lang]
  const refuse = (text: string) => page(<MessagePage lang={lang} text={text} />, 400)
  const repository = await findRepository(github(load, user.token), name)
  if (!repository) return refuse(words.notYours)
  if (repository.private) return refuse(words.isPrivate)
  const read = await readApps(load, user.token, repository)
  if (!read || read.apps.length === 0) return refuse(words.empty)
  const folders = read.apps.map((app) => app.folder)
  const app = read.apps.length === 1 ? read.apps[0] : read.apps.find((a) => a.folder === folder)
  if (!app) return page(<FoldersPage lang={lang} repository={name} folders={folders} />)
  if (app.bytes > MAX_APP_BYTES) return refuse(words.tooLarge)
  const manifest = readManifest(app.files["app.json"] ?? "")
  if (!manifest) return refuse(words.broken)
  return { repository, app, manifest, commit: read.commit }
}

const sourceOf = ({ html_url, default_branch }: Repository, { folder }: AppFolder) =>
  folder ? `${html_url}/tree/${default_branch}/${folder}` : html_url

const keyFrom = (repository: Repository, { folder }: AppFolder) =>
  (folder || repository.full_name)
    .split("/")
    .at(-1)
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    // every app here is for Openmers
    .replace(/^openmers-(?=[a-z])/, "")
    .replace(/^-|-$/g, "") ?? ""

const text = (value: unknown) => (typeof value === "string" ? value : "")

/** What stands in the form first: what the author wrote beside the app, then what the store has. */
function firstValues(visit: Visit, repository: Repository, app: AppFolder): FormValues {
  const own = readDraftListing(app)
  const about = (own.about ?? {}) as Record<string, unknown>
  const source = sourceOf(repository, app)
  const listed = visit.apps.find((entry) => entry.source === source)
  const license = repository.license?.spdx_id
  return {
    key: listed?.key ?? keyFrom(repository, app),
    version: text(own.version) || (listed ? "" : "1.0.0"),
    license:
      text(own.license) || listed?.license || (license === "NOASSERTION" ? "" : license) || "",
    aboutEn: text(about.en) || listed?.about.en || "",
    aboutTr: text(about.tr) || listed?.about.tr || "",
  }
}

async function send(visit: Visit): Promise<Response> {
  const { lang, load, user, page, now, apps } = visit
  const words = PUBLISH_WORDS[lang]
  const form = await visit.request.formData()
  const get = (name: string) => text(form.get(name)).trim()
  const picked = await chosen(visit, get("repository"), get("folder"))
  if (picked instanceof Response) return picked
  const { repository, app, manifest, commit } = picked
  const values: FormValues = {
    key: get("key"),
    version: get("version"),
    license: get("license"),
    aboutEn: get("aboutEn"),
    aboutTr: get("aboutTr"),
  }
  const publisher = repository.owner.login
  const listed = apps.find(({ key }) => key === values.key)
  const again = (problem: string) =>
    page(<SendPage {...formOf(visit, picked, values)} problem={problem} />, 400)
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(values.key)) return again(words.invalid(words.key))
  if (listed && listed.publisher.toLowerCase() !== publisher.toLowerCase()) {
    return again(words.taken(listed.publisher))
  }
  const listing = listingSchema.safeParse({
    publisher,
    source: sourceOf(repository, app),
    version: values.version,
    license: values.license,
    about: { en: values.aboutEn, ...(values.aboutTr ? { tr: values.aboutTr } : {}) },
  })
  if (!listing.success) {
    const [field, language] = listing.error.issues[0]?.path ?? []
    const about = language === "tr" ? words.aboutTr : words.aboutEn
    const labels: Record<string, string> = { version: words.version, license: words.license }
    return again(words.invalid(labels[String(field)] ?? about))
  }
  if (listed && !isNewer(values.version, listed.version)) return again(words.older(listed.version))
  const ask = github(load, await botToken(load, visit.bot, STORE_REPO, now))
  const files = Object.fromEntries(
    Object.entries(app.files).filter(([name]) => name !== LISTING_FILE),
  )
  const sent = await submitApp(ask, {
    key: values.key,
    name: manifest.name,
    listing: listing.data,
    files,
    commit,
    login: user.login,
  })
  return sent ? see(`${publishPath(lang)}?sent=1`) : again(words.tooMany)
}

type Picked = Exclude<Awaited<ReturnType<typeof chosen>>, Response>

const formOf = (visit: Visit, { repository, app, manifest }: Picked, values: FormValues) => ({
  lang: visit.lang,
  repository: repository.full_name,
  folder: app.folder,
  name: manifest.name,
  permissions: manifest.permissions,
  services: manifest.services.map(({ host }) => host),
  current: visit.apps.find(({ key }) => key === values.key)?.version ?? null,
  values,
})

/** `/publish`: sign in with GitHub, choose a repository, send the app in it for approval. */
export function createPublish(config: PublishConfig | null, load: Load, page: Answer) {
  const sealer = config && createSealer(config.sessionSecret)
  return async (input: PublishRequest): Promise<Response> => {
    const { request, lang, path, now } = input
    const url = new URL(request.url)
    const [step = "", ...rest] = path
    const failed = url.searchParams.has("failed")
    if (!config || !sealer) return page(<WelcomePage lang={lang} on={false} failed={false} />)
    // a form of another site must not send anything in the visitor's name
    if (request.method === "POST" && request.headers.get("origin") !== url.origin) {
      return new Response(null, { status: 403 })
    }
    if (request.method === "POST" && step === "out") return signOut(lang)
    // a browser that loads links ahead would start twice, and the second start undoes the first
    if (step === "start" && /prefetch/.test(request.headers.get("sec-purpose") ?? "")) {
      return new Response(null, { status: 503 })
    }
    if (step === "start") return startSignIn(config, sealer, { origin: url.origin, lang, now })
    try {
      if (step === "callback") return await finishSignIn(config, sealer, { request, load, now })
      const user = await readUser(sealer, request, now)
      if (!user) return page(<WelcomePage lang={lang} on failed={failed} />)
      // GitHub comes back from choosing repositories to one address, whatever language they left in
      if (url.searchParams.has("setup_action") && user.lang !== lang) {
        return see(publishPath(user.lang))
      }
      const visit: Visit = { ...input, user, load, bot: config.bot, page }
      if (request.method === "POST") return await send(visit)
      if (step) {
        const picked = await chosen(
          visit,
          [step, ...rest].join("/"),
          url.searchParams.get("folder"),
        )
        if (picked instanceof Response) return picked
        const values = firstValues(visit, picked.repository, picked.app)
        return page(<SendPage {...formOf(visit, picked, values)} />)
      }
      const repositories = await listRepositories(github(load, user.token))
      const ask = github(load, await botToken(load, config.bot, STORE_REPO, now))
      const owners = [...new Set(repositories.map(({ owner }) => owner.login))]
      const waiting = await Promise.all(owners.map((owner) => openRequests(ask, owner)))
      return page(
        <RepositoriesPage
          lang={lang}
          login={user.login}
          installUrl={`https://github.com/apps/${config.slug}/installations/new`}
          repositories={repositories}
          waiting={waiting.flat()}
          sent={url.searchParams.has("sent")}
        />,
      )
    } catch (error) {
      console.error("publishing failed", error)
      // a token GitHub no longer takes: sign in again
      if ((error as { status?: number }).status === 401) return signOut(lang)
      return page(<MessagePage lang={lang} text={PUBLISH_WORDS[lang].busy} />, 502)
    }
  }
}
