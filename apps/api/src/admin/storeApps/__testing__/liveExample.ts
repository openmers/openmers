import { openApp } from "../../../appKit/openApp"
import examples from "../examples.json" with { type: "json" }
import type { testCodeRunner } from "./codeRunner"

export type ExampleKey = keyof typeof examples

/** A shop with one of the examples live. */
export async function liveExample(
  key: ExampleKey,
  codeRunner: ReturnType<typeof testCodeRunner>,
  closers: (() => void)[],
) {
  const h = await openApp({ key, files: examples[key] }, codeRunner, closers)
  return { ...h, event: (name: string, order: string) => h.event(name, { order }) }
}
