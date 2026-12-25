import { z } from "zod"
import { github, type Load } from "./github"
import { forget, type Sealer } from "./session"
import type { Lang } from "./words"

export type User = { token: string; login: string }
export type SignInConfig = { clientId: string; clientSecret: string }

const HOUR = 3_600_000
const started = z.object({ state: z.string(), verifier: z.string(), lang: z.enum(["en", "tr"]) })
const user = z.object({ token: z.string(), login: z.string() })

const random = () =>
  crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "")

const redirect = (to: string, cookies: string[]) => {
  const headers = new Headers({ location: to, "cache-control": "no-store" })
  for (const cookie of cookies) headers.append("set-cookie", cookie)
  return new Response(null, { status: 303, headers })
}

export const publishPath = (lang: Lang) => (lang === "tr" ? "/tr/publish" : "/publish")

/** Sends the visitor to GitHub; `state` and the verifier tie the answer to this browser. */
export async function startSignIn(
  { clientId }: SignInConfig,
  sealer: Sealer,
  { origin, lang, now }: { origin: string; lang: Lang; now: number },
): Promise<Response> {
  const state = random()
  const verifier = random()
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
  const to = new URL("https://github.com/login/oauth/authorize")
  to.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/publish/callback`,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString()
  return redirect(to.toString(), [
    await sealer.seal("start", { state, verifier, lang }, now + HOUR / 6),
  ])
}

/** Takes the visitor back from GitHub and keeps their token in a sealed cookie, nowhere else. */
export async function finishSignIn(
  config: SignInConfig,
  sealer: Sealer,
  { request, load, now }: { request: Request; load: Load; now: number },
): Promise<Response> {
  const url = new URL(request.url)
  const start = started.safeParse(await sealer.open("start", request, now)).data
  const lang = start?.lang ?? "en"
  const failed = () => redirect(`${publishPath(lang)}?failed=1`, [forget("start")])
  const code = url.searchParams.get("code")
  if (!start || !code || url.searchParams.get("state") !== start.state) return failed()
  const answer = await load("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: start.verifier,
      redirect_uri: `${url.origin}/publish/callback`,
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const token = z.object({ access_token: z.string() }).safeParse(await answer.json()).data
  if (!token) return failed()
  const { login } = await github(load, token.access_token)("/user", z.object({ login: z.string() }))
  const kept = await sealer.seal("user", { token: token.access_token, login }, now + 8 * HOUR)
  return redirect(publishPath(lang), [kept, forget("start")])
}

export const signOut = (lang: Lang) => redirect(publishPath(lang), [forget("user")])

export const readUser = async (sealer: Sealer, request: Request, now: number) =>
  user.safeParse(await sealer.open("user", request, now)).data ?? null
