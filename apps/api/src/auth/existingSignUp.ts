import { canResendVerification, type Platform } from "@openmers/core"
import { accounts, users } from "@openmers/db"
import { hashPassword } from "better-auth/crypto"
import { and, eq, sql } from "drizzle-orm"

type ExistingSignUp = {
  platform: Platform
  now: () => number
  user: { id: string; email: string; emailVerified: boolean }
  request: Request | undefined
  sendVerificationEmail: (email: string) => Promise<unknown>
}

/** Password of the sign-up request (JSON or form body); `null` when it cannot be read. */
async function signUpPassword(request: Request | undefined): Promise<string | null> {
  if (!request) return null
  try {
    const type = request.headers.get("content-type") ?? ""
    const value = type.includes("application/json")
      ? ((await request.json()) as { password?: unknown }).password
      : (await request.formData()).get("password")
    return typeof value === "string" && value.length > 0 ? value : null
  } catch {
    return null
  }
}

/**
 * Sign-up for an address that already has an account. Verified: nothing (the caller already answered
 * generically). Unverified: the new request's password replaces the stored one and a fresh link is
 * mailed, so a verification click can only bind the password of the latest sign-up, never one an
 * earlier stranger chose for this mailbox. The mail budget (`canResendVerification`) caps both steps.
 */
export async function handleExistingSignUp(input: ExistingSignUp): Promise<void> {
  const { platform, user } = input
  if (user.emailVerified) return
  const password = await signUpPassword(input.request)
  if (!password) return
  if (!(await canResendVerification(platform, user.email, input.now()))) return
  const userId = Number(user.id)
  const hash = await hashPassword(password)
  await platform.atomic([
    platform.db
      .update(accounts)
      .set({ password: hash, updatedAt: new Date(input.now()) })
      .where(
        and(
          eq(accounts.userId, userId),
          eq(accounts.providerId, "credential"),
          // A verification that landed meanwhile freezes the password: only the owner changes it now.
          sql`EXISTS (SELECT 1 FROM ${users} WHERE ${users.id} = ${userId}
            AND ${users.emailVerified} = 0)`,
        ),
      )
      .toSQL(),
  ])
  await input.sendVerificationEmail(user.email)
}
