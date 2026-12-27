import { z } from "zod"

// Core checks the real limits (at most 10 fields, text up to 1000 code points after trimming); the
// string bound leaves room for surrogate pairs and stripped whitespace so a valid value never fails here.
export const personalizationInput = z
  .record(z.string().max(64), z.union([z.string().max(4000), z.boolean()]).nullable())
  .refine((value) => Object.keys(value).length <= 10, { message: "at most 10 fields" })
