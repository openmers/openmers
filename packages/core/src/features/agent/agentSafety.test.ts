import { expect, it } from "vitest"
import { redactSecrets } from "./secrets/redactSecrets"
import { stripForStrict } from "./tools/stripForStrict"

it("strips length keywords deeply and leaves the input untouched", () => {
  const schema = {
    type: "object",
    properties: {
      a: { type: "string", minLength: 1, maxLength: 5 },
      b: { type: "array", minItems: 1, items: { type: "string" } },
    },
  }
  expect(stripForStrict(schema)).toEqual({
    type: "object",
    properties: { a: { type: "string" }, b: { type: "array", items: { type: "string" } } },
  })
  expect(schema.properties.a.minLength).toBe(1)
})

it("redacts secrets", () => {
  expect(redactSecrets("key sk-abcdefghijklmnop1234 ok")).toBe("key [redacted] ok")
  expect(redactSecrets("Authorization: Bearer abcdefghijklmnopqrstuv")).toContain("[redacted]")
  expect(redactSecrets("password=hunter2")).toBe("[redacted]")
  expect(redactSecrets("plain text")).toBe("plain text")
})
