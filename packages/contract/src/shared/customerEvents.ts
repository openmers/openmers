import { z } from "zod"

const base = {
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1).max(60),
  /** What the visitor agrees to before it runs. */
  purpose: z.enum(["analytics", "marketing"]),
  enabled: z.boolean(),
}

export const pixelSchema = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("google"),
    tag: z.string().regex(/^(G|AW)-[A-Z0-9]{4,20}$/, "a tag like G-ABC123 or AW-123456"),
  }),
  z.object({
    ...base,
    kind: z.literal("meta"),
    tag: z.string().regex(/^\d{8,20}$/, "the pixel's number"),
  }),
  z.object({ ...base, kind: z.literal("custom"), code: z.string().trim().min(1).max(20_000) }),
])
export type Pixel = z.infer<typeof pixelSchema>

export const customerEventsSchema = z.object({
  /** `false` runs the pixels at once, for shops whose law asks for no consent. */
  askConsent: z.boolean(),
  pixels: z.array(pixelSchema).max(10),
})
export type CustomerEvents = z.infer<typeof customerEventsSchema>
