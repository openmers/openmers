import type { Platform } from "../../../platform"
import { SecretError, type SecretRef, setSecret, useSecret } from "../../secrets"
import { requireInstalledApp } from "../uninstallApp"
import { newWebhookSecret, webhookSecretRef } from "./secret"

/** How long deliveries are also signed with the secret that was replaced. */
export const WEBHOOK_SECRET_OVERLAP_MS = 24 * 60 * 60 * 1000

/** The replaced secret as `<valid until, epoch ms>:<secret>`. */
const previousRef = (installationId: number): SecretRef => ({
  ...webhookSecretRef(installationId),
  key: "webhook.secret.previous",
})

async function readSecret(p: Pick<Platform, "db" | "secrets">, ref: SecretRef) {
  try {
    return await useSecret(p, ref, (value) => value)
  } catch (error) {
    if (error instanceof SecretError && error.code === "SECRET_NOT_FOUND") return null
    throw error
  }
}

/** Secrets that sign a delivery now: the current one, then the replaced one while it is still valid. */
export async function signingSecrets(
  p: Pick<Platform, "db" | "secrets">,
  installationId: number,
  now: number,
): Promise<string[]> {
  const current = await useSecret(p, webhookSecretRef(installationId), (value) => value)
  const previous = await readSecret(p, previousRef(installationId))
  if (!previous) return [current]
  const split = previous.indexOf(":")
  return Number(previous.slice(0, split)) > now ? [current, previous.slice(split + 1)] : [current]
}

export type RotatedWebhookSecret = { secret: string; previousValidUntil: number }

/**
 * Gives the app a new signing secret, returned once. The old one keeps signing next to it for a day,
 * so the app can switch without missing a delivery.
 */
export async function rotateWebhookSecret(
  p: Pick<Platform, "db" | "atomic" | "secrets">,
  input: { publicId: string; adminUserId: number },
  now: number,
): Promise<RotatedWebhookSecret> {
  const app = await requireInstalledApp(p, input.publicId)
  const actor = { type: "admin", id: input.adminUserId } as const
  const previousValidUntil = now + WEBHOOK_SECRET_OVERLAP_MS
  const old = await readSecret(p, webhookSecretRef(app.id))
  // The old one is kept first: if the second write fails, nothing has changed for the app.
  if (old) await setSecret(p, previousRef(app.id), `${previousValidUntil}:${old}`, now, actor)
  const secret = newWebhookSecret()
  await setSecret(p, webhookSecretRef(app.id), secret, now, actor)
  return { secret, previousValidUntil }
}
