import { z } from "zod"

/** A refused capture/release/pending event whose payment method differs from the checkout's. */
export const methodMismatchSchema = z.object({
  reservation: z.string(),
  event: z.enum(["capture", "release", "pending"]),
  method: z.string(),
  reservationMethod: z.string(),
  reference: z.string().nullable(),
  amount: z.number().int().nullable(),
  currency: z.string().nullable(),
  reason: z.enum(["method", "amount", "store_credit"]),
  expectedAmount: z.number().int().nullable(),
  expectedCurrency: z.string().nullable(),
  at: z.number().int(),
})

export const pendingTransferSchema = z.object({
  id: z.string(),
  orderId: z.string().nullable(),
  number: z.string().nullable(),
  email: z.string().nullable(),
  amount: z.number().int(),
  currency: z.string(),
  created: z.number().int(),
  expires: z.number().int(),
})

export const orderStepSchema = z.object({
  id: z.string(),
  kind: z.string(),
  topic: z.string(),
  status: z.enum(["pending", "sending", "sent", "failed", "dead"]),
  attempts: z.number().int(),
  lastError: z.string().nullable(),
  nextAttemptAt: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
