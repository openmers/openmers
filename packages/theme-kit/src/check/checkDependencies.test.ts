import { expect, it } from "vitest"
import { checkDependencies } from "./checkDependencies"

const pkg = (value: unknown) => [{ path: "package.json", content: JSON.stringify(value, null, 2) }]

it("passes allowlisted packages and a theme without package.json", () => {
  expect(checkDependencies([])).toEqual([])
  expect(
    checkDependencies(
      pkg({ dependencies: { svelte: "^5.0.0" }, devDependencies: { astro: "^7.0.0" } }),
    ),
  ).toEqual([])
})

it("flags every package outside the allowlist in any dependency field, with its line", () => {
  expect(
    checkDependencies(
      pkg({
        dependencies: { svelte: "^5.0.0", axios: "^1.0.0" },
        peerDependencies: { "left-pad": "1.0.0" },
      }),
    ),
  ).toEqual([
    { path: "package.json", line: 4, rule: "dependency axios" },
    { path: "package.json", line: 7, rule: "dependency left-pad" },
  ])
})

it("accepts an owner-widened allowlist and rejects unreadable JSON", () => {
  expect(checkDependencies(pkg({ dependencies: { axios: "1" } }), ["axios"])).toEqual([])
  expect(checkDependencies([{ path: "package.json", content: "[]" }])).toEqual([
    { path: "package.json", line: 1, rule: "package json" },
  ])
})
