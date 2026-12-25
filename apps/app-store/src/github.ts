import { z } from "zod"

const API = "https://api.github.com"

export class GithubError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`GitHub answered ${status} for ${path}`)
  }
}

export type Load = typeof fetch
export type Ask = <T>(path: string, schema: z.ZodType<T>, init?: RequestInit) => Promise<T>

const headers = (token: string) => ({
  accept: "application/vnd.github+json",
  authorization: `Bearer ${token}`,
  "user-agent": "openmers-apps",
  "x-github-api-version": "2022-11-28",
})

/** Calls of GitHub's API with one token; the answer is read by `schema`, never trusted as it is. */
export const github =
  (load: Load, token: string): Ask =>
  async (path, schema, init = {}) => {
    const answer = await load(`${API}${path}`, {
      ...init,
      headers: headers(token),
      signal: AbortSignal.timeout(15_000),
    })
    if (!answer.ok) throw new GithubError(answer.status, path)
    return schema.parse(await answer.json())
  }

/** NULL instead of an error where the thing asked for does not exist. */
export const orNull = <T>(answer: Promise<T>): Promise<T | null> =>
  answer.catch((error) => {
    if (error instanceof GithubError && error.status === 404) return null
    throw error
  })

/** The archive of one commit; GitHub redirects to its file server, which must not see the token. */
export async function readArchive(load: Load, token: string, repo: string, commit: string) {
  const path = `/repos/${repo}/tarball/${commit}`
  const moved = await load(`${API}${path}`, { headers: headers(token), redirect: "manual" })
  const to = moved.headers.get("location")
  if (!to || new URL(to).hostname !== "codeload.github.com") throw new GithubError(502, path)
  const answer = await load(to, { signal: AbortSignal.timeout(20_000) })
  if (!answer.ok || !answer.body) throw new GithubError(answer.status, path)
  return answer.body.pipeThrough(
    new DecompressionStream("gzip") as ReadableWritablePair<Uint8Array, Uint8Array>,
  )
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
const encode = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)))

export type Bot = { appId: string; privateKey: string }

/** A token of the store's own bot for one repository, good for an hour. */
export async function botToken(load: Load, bot: Bot, repo: string, now: number): Promise<string> {
  const der = Uint8Array.from(atob(bot.privateKey.replace(/-----[^-]+-----|\s/g, "")), (char) =>
    char.charCodeAt(0),
  )
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
  const key = await crypto.subtle.importKey("pkcs8", der, algorithm, false, ["sign"])
  const seconds = Math.floor(now / 1000)
  const claims = { iat: seconds - 60, exp: seconds + 540, iss: bot.appId }
  const text = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`
  const signed = await crypto.subtle.sign(algorithm.name, key, new TextEncoder().encode(text))
  const ask = github(load, `${text}.${base64url(new Uint8Array(signed))}`)
  const { id } = await ask(`/repos/${repo}/installation`, z.object({ id: z.number() }))
  const { token } = await ask(
    `/app/installations/${id}/access_tokens`,
    z.object({ token: z.string() }),
    { method: "POST", body: JSON.stringify({ repositories: [repo.split("/")[1]] }) },
  )
  return token
}
