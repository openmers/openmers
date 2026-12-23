import { secrets, serviceKeys } from "@openmers/db"
import { and, asc, eq, ne, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { type AuditActor, auditStatement } from "../audit"
import { type SecretRef, setSecret } from "../secrets"
import { cleanHosts, ServiceError } from "./hosts"

export type ServiceKey = { name: string; hosts: string[]; ending: string; updatedAt: number }

export const KEY_NAME = /^[A-Z][A-Z0-9_]{0,63}$/

type Ctx = {
  platform: Pick<Platform, "db" | "atomic" | "secrets">
  now: number
  actor: AuditActor
}

const prefixOf = (name: string) => `service:${name}:`

/** The value is sealed to its name and hosts: neither can be changed without typing it again. */
export const serviceKeyRef = (key: Pick<ServiceKey, "name" | "hosts">): SecretRef => ({
  scope: "global",
  scopeId: 0,
  key: `${prefixOf(key.name)}${key.hosts.join(",")}`,
})

export async function listServiceKeys(p: Pick<Platform, "db">): Promise<ServiceKey[]> {
  return p.db
    .select({
      name: serviceKeys.name,
      hosts: serviceKeys.hosts,
      ending: serviceKeys.ending,
      updatedAt: serviceKeys.updatedAt,
    })
    .from(serviceKeys)
    .orderBy(asc(serviceKeys.name))
}

/** Values of a name that are no longer in use. */
const oldValues = (db: Platform["db"], name: string, keep?: string) =>
  db
    .delete(secrets)
    .where(
      and(
        eq(secrets.scope, "global"),
        // not LIKE: a `_` in the name would match other names too
        sql`substr(${secrets.key}, 1, ${prefixOf(name).length}) = ${prefixOf(name)}`,
        keep === undefined ? undefined : ne(secrets.key, keep),
      ),
    )
    .toSQL()

/** Saves a key, or replaces its value and hosts together. */
export async function saveServiceKey(
  ctx: Ctx,
  input: { name: string; hosts: readonly string[]; value: string },
): Promise<ServiceKey> {
  if (!KEY_NAME.test(input.name)) {
    throw new ServiceError("INVALID_INPUT", "a key name has capital letters, digits and _")
  }
  const hosts = cleanHosts(input.hosts)
  const value = input.value.trim()
  // it goes into a header, where a line break would start another one
  if (!/^[\x20-\x7e]{4,4096}$/.test(value)) {
    throw new ServiceError(
      "INVALID_INPUT",
      "the key must be one line of 4 to 4096 plain characters",
    )
  }
  const { platform, now, actor } = ctx
  const ref = serviceKeyRef({ name: input.name, hosts })
  await setSecret(platform, ref, value, now, actor)
  const row = { hosts, ending: value.length > 12 ? value.slice(-4) : "", updatedAt: now }
  await platform.atomic([
    platform.db
      .insert(serviceKeys)
      .values({ name: input.name, ...row, createdAt: now })
      .onConflictDoUpdate({ target: serviceKeys.name, set: row })
      .toSQL(),
    oldValues(platform.db, input.name, ref.key),
  ])
  return { name: input.name, ...row }
}

export async function removeServiceKey(ctx: Ctx, name: string): Promise<void> {
  const { platform, now, actor } = ctx
  if (!(await listServiceKeys(platform)).some((key) => key.name === name)) {
    throw new ServiceError("NOT_FOUND", `no saved key ${name}`)
  }
  await platform.atomic([
    platform.db.delete(serviceKeys).where(eq(serviceKeys.name, name)).toSQL(),
    oldValues(platform.db, name),
    auditStatement(
      platform.db,
      { actor, action: "serviceKeys:remove", entityType: "service_key", entityPublicId: name },
      now,
    ),
  ])
}
