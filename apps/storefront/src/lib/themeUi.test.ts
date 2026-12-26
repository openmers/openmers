import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")

it.each([
  ["Input", "input"],
  ["Textarea", "textarea"],
  ["Label", "label"],
  ["NativeSelect", "native-select"],
  ["Table", "table"],
  ["Empty", "empty"],
])("%s looks like the shadcn/ui part small apps use", (name, part) => {
  const theme = read(`../themes/default/components/ui/${name}.astro`)
  const [, look = "missing"] = theme.match(/const look =\s*"([^"]+)"/) ?? []
  expect(read(`../../../../packages/shop-ui/src/components/${part}.tsx`)).toContain(look)
})
