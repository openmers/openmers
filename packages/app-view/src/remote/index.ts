import type { FromFrame, ToFrame } from "@openmers/contract/appFrame"
import { createElement } from "react"
import type { AppScripts } from "../page"
import type { AppTree } from "../tree"
import { installFormData, revive } from "./events"
import { provided } from "./kits"
import { loadModules } from "./loadModules"
import { createRoot } from "./reconciler"
import { handlerOf, serialize } from "./serialize"
import { createShop } from "./shop"

/** What the page around sends to the app's code, and what comes back. */
export type ToRemote =
  | { type: "call"; call: string; args: unknown[]; seq: number }
  | Extract<ToFrame, { type: "openmers:app:result" }>
export type FromRemote = { type: "tree"; tree: AppTree; done: number } | FromFrame

/** Runs a view of an app: every change is sent as a tree. Answers what takes the messages of the page. */
export function startRemote(
  page: AppScripts,
  props: Record<string, unknown>,
  send: (message: FromRemote) => void,
) {
  installFormData()
  const { shop, settle, openCalls } = createShop(send)
  /** Last call of the page that was answered; its own changes to a field wait for it. */
  let done = 0
  let broken = false
  const report = (error: unknown) =>
    send({
      type: "openmers:app:error",
      message: error instanceof Error ? error.message : String(error),
    })
  let told = 0
  const show = () => {
    told = done
    const tree: AppTree = serialize(root)
    // React clears what broke before it says so; what the visitor sees stays then
    if (tree.length > 0) send({ type: "tree", tree, done })
    else queueMicrotask(() => broken || send({ type: "tree", tree, done }))
  }
  const { root, render, act } = createRoot(show, (error) => {
    broken ||= root.children.length === 0
    report(error)
  })
  const Page = loadModules(page, { ...provided, "@openmers/app": { shop } })
  render(createElement(Page, props))

  function receive(message: ToRemote): void {
    if (message.type === "openmers:app:result") {
      settle(message)
      return
    }
    const handler = handlerOf(root, message.call)
    done = message.seq
    act(() => {
      try {
        const answer = handler?.(...revive(message.args))
        if (answer instanceof Promise) answer.catch(report)
      } catch (error) {
        report(error)
      }
    })
    // also when nothing changed: the page waits for the answer to its call
    if (told !== done) show()
  }
  return { receive, openCalls }
}
