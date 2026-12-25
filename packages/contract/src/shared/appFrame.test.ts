import { expect, it } from "vitest"
import { fromFrame } from "./appFrame"

it("shares only pages of this shop, in the ways there are", () => {
  const share = { type: "openmers:app:share", id: 1, path: "/apps/x?c=1", text: "Look", by: "copy" }
  expect(fromFrame(share)).toEqual(share)
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", 7]) {
    expect(fromFrame({ ...share, path })).toBeNull()
  }
  expect(fromFrame({ ...share, by: "mail" })).toBeNull()
  expect(fromFrame({ ...share, id: undefined })).toBeNull()
})

it("asks for items and the cart with lists only", () => {
  const add = { type: "openmers:app:add", id: 2, lines: [{ variant: "var_1", quantity: 1 }] }
  expect(fromFrame(add)).toEqual(add)
  expect(fromFrame({ ...add, lines: "all" })).toBeNull()
  expect(fromFrame({ type: "openmers:app:items", id: 3, variants: null })).toBeNull()
})
