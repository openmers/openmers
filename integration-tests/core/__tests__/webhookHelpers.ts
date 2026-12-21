import { appInstallations } from "@openmers/db"
import { createAdminUser } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { eq } from "drizzle-orm"
import { expect } from "vitest"
import {
  createDeliverWebhook,
  defineHandlers,
  enqueueWebhookStatements,
  installPrivateApp,
  type WebhookFetch,
} from "../../../packages/core/src"
import { testPlatform } from "./helpers"

// Shared by the webhook delivery tests. The test body runs on real SQLite; only the network is fake (04-genisletme/03 §7).
export const NOW = 1_700_000_000_000
export const ADMIN_ID = 1
export const HOOK = "https://app.example/hooks"
export const PUBLIC_RESOLVE = async () => ["93.184.216.34"]

export type Platform = ReturnType<typeof testPlatform>

export async function install(p: Platform, withWebhook: boolean) {
  const result = await installPrivateApp(
    p,
    {
      name: "Loyalty",
      permissions: [],
      installedByAdminId: ADMIN_ID,
      webhooks: withWebhook ? [{ topic: "order.placed", url: HOOK }] : [],
    },
    NOW,
  )
  expect(result.webhookSecret).toMatch(/^whsec_/)
  return result
}

export async function enqueue(p: Platform, topic = "order.placed") {
  const statements = await enqueueWebhookStatements(p, {
    topic,
    payload: { order: "ord_test01" },
    now: NOW,
  })
  if (statements.length > 0) await p.atomic(statements)
  return statements.length
}

export function fakeFetch(status: number) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchImpl: WebhookFetch = async (url, init) => {
    calls.push({ url, init })
    return new Response(status === 204 ? null : "{}", { status })
  }
  return { calls, fetchImpl }
}

export function handler(fetchImpl: WebhookFetch) {
  return defineHandlers({
    webhook: createDeliverWebhook({
      fetch: fetchImpl,
      resolve: PUBLIC_RESOLVE,
      allowPrivate: false,
      clock: () => NOW,
      timeoutMs: 1_000,
    }),
  })
}

export function job(appInstallationId: number) {
  return {
    id: 1,
    publicId: "evt_test000001",
    kind: "webhook" as const,
    topic: "order.placed",
    payload: { order: "ord_test01" },
    appInstallationId,
    attempts: 0,
  }
}

export async function appRow(p: Platform, publicId: string) {
  const [row] = await p.db
    .select()
    .from(appInstallations)
    .where(eq(appInstallations.publicId, publicId))
  if (!row) throw new Error("no app")
  return row
}

/** Real SQLite with one admin and an awake vault (webhook secrets need it). */
export async function webhookPlatform(conn: Database.Database) {
  await createAdminUser(conn, {
    id: ADMIN_ID,
    publicId: "adm_wh_test01",
    name: "Admin",
    email: "admin@example.com",
    now: NOW,
  })
  return { ...testPlatform(conn), secrets: { kek: "test-kek" } }
}
