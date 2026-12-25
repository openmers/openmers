import { describe, expect, it } from "vitest"
import { z } from "zod"
import { procedure } from "../shared/procedure"
import { apiShape, breaks } from "./apiShape"

describe("breaks", () => {
  it("tells a break from an addition", () => {
    const shape = (input: z.ZodType, output: z.ZodType) =>
      apiShape({ shop: { get: procedure.input(input).output(output) } })
    const input = z.object({ id: z.string(), sort: z.enum(["name", "price"]).optional() })
    const output = z.object({ name: z.string(), tags: z.array(z.object({ id: z.number() })) })
    const before = shape(input, output)

    const more = shape(
      input.extend({ page: z.number().optional(), at: z.object({ x: z.number() }).optional() }),
      output.extend({ price: z.number() }),
    )
    expect(breaks(before, more)).toEqual([])
    expect(breaks(before, {})).toEqual(["shop.get: removed"])
    const less = shape(
      z.object({ id: z.string(), sort: z.enum(["name"]).optional(), lang: z.string() }),
      z.object({ name: z.string().nullable(), tags: z.array(z.object({ id: z.string() })) }),
    )
    expect(breaks(before, less)).toEqual([
      "shop.get → name: was string, is null | string",
      "shop.get → tags[].id: was number, is string",
      'shop.get ← sort: took "name" | "price" | ?, takes "name" | ?',
      "shop.get ← lang: now required",
    ])
  })
})
