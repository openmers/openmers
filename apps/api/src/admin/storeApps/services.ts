import {
  hostAllowed,
  listServiceKeys,
  type OutsideAnswer,
  outsideTarget,
  type Platform,
  requestOutside,
  type StoreAppCode,
  type StoreAppManifest,
} from "@openmers/core"
import { z } from "zod"

type Services = StoreAppManifest["services"]

const requestSchema = z.strictObject({
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
  url: z.string().max(4000),
  headers: z.record(z.string().max(100), z.string().max(4000)).optional(),
  body: z.unknown().optional(),
})

/** `api.example.com` is covered by itself or by `*.example.com`; a wildcard only by the same one. */
const covered = (host: string, hosts: readonly string[]) =>
  hosts.includes(host) || (!host.startsWith("*.") && hostAllowed(host, hosts))

/** Each service with whether its key is saved for that host; without a key there is nothing to save. */
export async function serviceStates(platform: Pick<Platform, "db">, services: Services) {
  if (services.length === 0) return []
  const saved = await listServiceKeys(platform)
  return services.map(({ host, key, label, optional }) => ({
    host,
    key: key ?? null,
    label: label ?? null,
    optional: optional ?? false,
    ready: key === undefined || saved.some((s) => s.name === key && covered(host, s.hosts)),
  }))
}

export async function serviceProblems(
  platform: Pick<Platform, "db">,
  manifest: StoreAppManifest | null,
): Promise<string[]> {
  return (await serviceStates(platform, manifest?.services ?? []))
    .filter(({ ready, optional }) => !ready && !optional)
    .map(({ host, key }) => `the key ${key} is not saved for ${host}; ask for it in the chat`)
}

/**
 * `store("fetch")`: an app reaches only the hosts of its manifest, with the keys listed there, which a person
 * saw before applying it. A draft nobody reviewed yet may only read, and only where a saved key goes anyway:
 * otherwise writing a draft would be a way to send shop data anywhere.
 */
export async function appFetch(
  platform: Pick<Platform, "db" | "secrets" | "outside">,
  app: Pick<StoreAppCode, "manifest" | "draftId">,
  raw: unknown,
): Promise<OutsideAnswer> {
  const parsed = requestSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error(`invalid input: ${issue?.path.join(".") || "(root)"}: ${issue?.message}`)
  }
  const request = parsed.data
  const { host, keys } = outsideTarget(request)
  const listed = app.manifest.services.filter((service) => hostAllowed(host, [service.host]))
  if (listed.length === 0) throw new Error(`app.json lists no service ${host}`)
  const missing = keys.find((key) => !listed.some((service) => service.key === key))
  if (missing) throw new Error(`app.json does not list the key ${missing} for ${host}`)
  if (app.draftId !== 0) {
    if (request.method !== "GET") {
      throw new Error("a draft can only read from a service; this works once the app is applied")
    }
    const saved = await listServiceKeys(platform)
    if (!saved.some((key) => hostAllowed(host, key.hosts))) {
      throw new Error(`${host} is new to this shop; a draft can try it once a key is saved for it`)
    }
  }
  return requestOutside(platform, request)
}
