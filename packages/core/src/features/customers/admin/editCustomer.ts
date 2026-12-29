import { customers } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import { type AtomicStatement, affected } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../account/auditActor"
import { addAddress } from "../addresses/addAddress"
import { deleteAddress } from "../addresses/deleteAddress"
import { setDefaultAddress } from "../addresses/setDefault"
import { updateAddress } from "../addresses/updateAddress"
import { consentStatements, customerConsent } from "../consents/recordConsent"
import { normalizeEmail } from "../email/normalizeEmail"
import { type CustomerAdminCtx, CustomerError } from "../types"
import { type CustomerRef, editableCustomer } from "./contact"

type Write = CustomerRef & { version: number }

/** Audit row for an edit; with a version, only when the customer moved on to the next one. */
export function edited(
  ctx: CustomerAdminCtx,
  input: CustomerRef & { version?: number },
  action: string,
  after: Record<string, unknown>,
): AtomicStatement {
  return auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action,
      entityType: "customer",
      entityPublicId: input.customerPublicId,
      channelId: input.channelId,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    input.version === undefined
      ? undefined
      : sql`EXISTS (SELECT 1 FROM ${customers} WHERE ${customers.publicId} = ${input.customerPublicId}
          AND ${customers.version} = ${input.version + 1} AND ${customers.updatedAt} = ${ctx.now})`,
  )
}

/** The same ctx with one more statement at the end of its `atomic()`, right after the version bump. */
function audited(ctx: CustomerAdminCtx, statement: AtomicStatement): CustomerAdminCtx {
  const { platform } = ctx
  return {
    ...ctx,
    platform: {
      ...platform,
      db: platform.db,
      atomic: (statements) => platform.atomic([...statements, statement]),
    },
  }
}

export type UpdateAdminCustomerInput = Write & {
  email?: string
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
}

/**
 * Corrects the customer's name, phone or e-mail. A customer with an account signs in with the
 * e-mail, so it is refused there; a new e-mail starts unverified and without an old bounce mark.
 */
export async function updateAdminCustomer(
  ctx: CustomerAdminCtx,
  input: UpdateAdminCustomerInput,
): Promise<{ version: number }> {
  const row = await editableCustomer(ctx.platform, input)
  const patch: Partial<typeof customers.$inferInsert> = {}
  if (input.firstName !== undefined) patch.firstName = input.firstName?.trim() || null
  if (input.lastName !== undefined) patch.lastName = input.lastName?.trim() || null
  if (input.phone !== undefined) patch.phone = input.phone?.trim() || null
  const emailChanges = input.email !== undefined && input.email.trim() !== row.email
  if (input.email !== undefined && emailChanges) {
    if (row.userId !== null) {
      throw new CustomerError(
        "INVALID_INPUT",
        "This customer signs in with this e-mail, so only they can change it.",
      )
    }
    patch.email = input.email.trim()
    patch.emailNormalized = normalizeEmail(input.email)
    patch.emailVerifiedAt = null
    patch.emailBouncedAt = null
  }
  const db = ctx.platform.db
  try {
    const result = await ctx.platform.atomic([
      db
        .update(customers)
        .set({ ...patch, version: sql`${customers.version} + 1`, updatedAt: ctx.now })
        .where(
          and(
            eq(customers.id, row.id),
            eq(customers.version, input.version),
            // an account opened in the meantime owns the e-mail
            emailChanges ? isNull(customers.userId) : undefined,
          ),
        )
        .toSQL(),
      edited(ctx, input, "customers:update", { fields: Object.keys(patch) }),
    ])
    if (!affected(result, 0)) {
      throw new CustomerError("CONFLICT", "version conflict: the customer changed")
    }
  } catch (error) {
    if (error instanceof Error && /UNIQUE.*customers\.email_normalized/is.test(error.message)) {
      throw new CustomerError("CONFLICT", "a customer with this email already exists")
    }
    throw error
  }
  return { version: input.version + 1 }
}

export type SaveCustomerAddressInput = Write & {
  /** Absent for a new address. */
  addressPublicId?: string
  address: unknown
  defaultShipping?: boolean
  defaultBilling?: boolean
}

/** Adds an address or replaces one, and makes it a default when asked. */
export async function saveCustomerAddress(
  ctx: CustomerAdminCtx,
  input: SaveCustomerAddressInput,
): Promise<{ publicId: string; version: number }> {
  const { id: customerId } = await editableCustomer(ctx.platform, input)
  const { address, addressPublicId, version } = input
  const logged = audited(ctx, edited(ctx, input, "customers:save_address", { addressPublicId }))
  if (!addressPublicId) {
    const { defaultShipping, defaultBilling } = input
    return addAddress(logged, { customerId, version, address, defaultShipping, defaultBilling })
  }
  let saved = await updateAddress(logged, {
    customerId,
    version,
    publicId: addressPublicId,
    address,
  })
  for (const kind of ["shipping", "billing"] as const) {
    if (!(kind === "shipping" ? input.defaultShipping : input.defaultBilling)) continue
    const next = { customerId, version: saved.version, publicId: addressPublicId, kind }
    saved = { publicId: addressPublicId, ...(await setDefaultAddress(ctx, next)) }
  }
  return saved
}

export async function deleteCustomerAddress(
  ctx: CustomerAdminCtx,
  input: Write & { addressPublicId: string },
): Promise<{ version: number }> {
  const { id: customerId } = await editableCustomer(ctx.platform, input)
  const { addressPublicId: publicId, version } = input
  const row = edited(ctx, input, "customers:delete_address", { addressPublicId: publicId })
  return deleteAddress(audited(ctx, row), { customerId, version, publicId })
}

/**
 * Records what the customer said about marketing e-mail outside the shop. `reason` (where and how
 * they said it) stays in the consent log as the proof. No row is added when nothing changes.
 */
export async function setCustomerMarketing(
  ctx: CustomerAdminCtx,
  input: CustomerRef & { granted: boolean; reason: string },
): Promise<{ changed: boolean }> {
  const row = await editableCustomer(ctx.platform, input)
  const current = await customerConsent(ctx.platform, row.id)
  if ((current?.granted ?? false) === input.granted) return { changed: false }
  const { granted, reason } = input
  await ctx.platform.atomic([
    ...consentStatements(
      ctx.platform,
      { customerId: row.id, granted, source: "admin", reason },
      ctx.now,
    ),
    edited(ctx, input, "customers:set_marketing", { granted }),
  ])
  return { changed: true }
}
