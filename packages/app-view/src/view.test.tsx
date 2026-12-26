import { act } from "react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import { appViewHtml } from "./host/server"
import { showAppView } from "./host/showAppView"
import type { AppScripts } from "./page"
import { type FromRemote, startRemote, type ToRemote } from "./remote"
import { renderOnce } from "./remote/once"

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
})
afterEach(() => document.body.replaceChildren())

/** A view written as the compiler leaves it. */
const page = (body: string): AppScripts => ({
  entry: "view.tsx",
  modules: {
    "view.tsx": new Function(
      "require",
      "module",
      "exports",
      `const { useState } = require("react"); const { jsx, jsxs } = require("react/jsx-runtime")
       const ui = require("@openmers/shop-ui"); const icons = require("@openmers/shop-ui/icons")
       const { shop } = require("@openmers/app")
       exports.default = (props) => { ${body} }`,
    ) as never,
  },
})
const place = { app: "demo", images: ["https://cdn.example.com"], dir: "ltr" as const }

/** Server picture, page and app together; only data goes between them, as through `postMessage`. */
function open(scripts: AppScripts, props = {}) {
  const first = renderOnce(scripts, props)
  const element = document.createElement("div")
  element.innerHTML = appViewHtml(first, place)
  document.body.append(element)
  const sent = element.innerHTML
  const sentByApp: FromRemote[] = []
  const remote: { receive?(message: ToRemote): void } = {}
  const view = showAppView(element, { ...place, first }, (call, args, seq) =>
    queueMicrotask(() => remote.receive?.(structuredClone({ type: "call", call, args, seq }))),
  )
  Object.assign(
    remote,
    startRemote(scripts, props, (message) => {
      const copy = structuredClone(message)
      if (copy.type === "tree") view.show(copy.tree, copy.done)
      else sentByApp.push(copy)
    }),
  )
  return { element, sent, sentByApp, remote }
}
const find = <T extends HTMLElement>(element: HTMLElement, query: string) =>
  vi.waitFor(() => {
    const found = element.querySelector<T>(query)
    if (!found) throw new Error(`no ${query}`)
    return found
  })

it("is in the page the server sends, and the same elements come to life", async () => {
  const scripts = page(`const [n, setN] = useState(props.from)
    return jsxs(ui.Button, { variant: "outline", id: "more", onClick: () => setN(n + 1),
      children: [jsx(icons.Send, {}), "Pressed ", n] })`)
  const { element, sent } = open(scripts, { from: 2 })
  expect(sent).toContain("<svg")
  expect(sent).toContain('id="demo-more"')
  const button = await find<HTMLButtonElement>(element, "button")
  expect(button.textContent).toBe("Pressed 2")
  expect(button.type).toBe("button")
  await vi.waitFor(() => {
    button.click()
    expect(button.textContent).not.toBe("Pressed 2")
  })
  expect(element.querySelector("button")).toBe(button)
})

it("keeps every letter of a field while the app answers", async () => {
  const scripts = page(`const [text, setText] = useState("")
    return jsxs("div", { children: [
      jsx(ui.Input, { value: text, onChange: (event) => setText(event.target.value.toUpperCase()) }),
      jsx("p", { children: text })] })`)
  const { element } = open(scripts)
  const input = await find<HTMLInputElement>(element, "input")
  await new Promise((resolve) => setTimeout(resolve, 50))
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
  set?.call(input, "ab")
  input.dispatchEvent(new Event("input", { bubbles: true }))
  expect(input.value).toBe("ab")
  await vi.waitFor(() => expect(element.querySelector("p")?.textContent).toBe("AB"))
  expect(input.value).toBe("AB")
})

it("sends a form's fields, and the form stays on the page", async () => {
  const scripts = page(`const [sent, setSent] = useState("")
    return jsxs("form", { onSubmit: (event) => { event.preventDefault()
        setSent(new FormData(event.currentTarget).get("mail")) },
      children: [jsx(ui.Input, { name: "mail", defaultValue: "a@b.c" }),
        jsx(ui.Button, { children: "Go" }), jsx("output", { children: sent })] })`)
  const { element } = open(scripts)
  const form = await find<HTMLFormElement>(element, "form")
  await new Promise((resolve) => setTimeout(resolve, 50))
  const event = new Event("submit", { bubbles: true, cancelable: true })
  form.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  await vi.waitFor(() => expect(element.querySelector("output")?.textContent).toBe("a@b.c"))
})

it("asks the page for what it may do, and gets the answer", async () => {
  const scripts = page(`const [text, setText] = useState("-")
    return jsx(ui.Button, { onClick: async () => setText(await shop.run("look", 1)), children: text })`)
  const { element, sentByApp, remote } = open(scripts)
  const button = await find<HTMLButtonElement>(element, "button")
  await vi.waitFor(() => {
    button.click()
    expect(sentByApp[0]).toMatchObject({ type: "openmers:app:run", run: "look", input: 1 })
  })
  remote.receive?.({ type: "openmers:app:result", id: 1, ok: true, output: "done" })
  await act(async () => undefined)
  await vi.waitFor(() => expect(button.textContent).toBe("done"))
})

it("keeps what is there when the app breaks", async () => {
  const scripts = page(`const [on, setOn] = useState(false)
    if (on) throw new Error("oh no")
    return jsx(ui.Button, { onClick: () => setOn(true), children: "Go" })`)
  const { element, sentByApp } = open(scripts)
  const button = await find<HTMLButtonElement>(element, "button")
  await vi.waitFor(() => {
    button.click()
    expect(sentByApp[0]).toEqual({ type: "openmers:app:error", message: "oh no" })
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(element.textContent).toBe("Go")
})

it("lets nothing into the page that runs, loads or leads elsewhere", () => {
  const scripts =
    page(`return jsxs("div", { dangerouslySetInnerHTML: undefined, "data-app-view": "x",
      style: { color: "red", backgroundImage: "url(https://evil.test/?q=1)" }, children: [
      jsx("script", { children: "alert(1)" }), jsx("iframe", { src: "/admin", srcDoc: "x" }),
      jsx("a", { href: "javascript:alert(1)", ping: "https://evil.test", children: "a" }),
      jsx("a", { href: "https://evil.test", children: "b" }), jsx("a", { href: "//evil.test", children: "c" }),
      jsx("a", { href: "/cart", children: "d" }),
      jsx("img", { src: "https://evil.test/x.png", srcSet: "https://evil.test/y.png 2x" }),
      jsx("img", { src: "https://cdn.example.com/x.png" }),
      jsx("form", { action: "https://evil.test", children: jsx("input", { type: "password", formAction: "https://evil.test" }) }),
    ] })`)
  const html = appViewHtml(renderOnce(scripts, {}), place)
  expect(html).not.toMatch(/evil|javascript|<script|<iframe|password|data-app-view/)
  expect(html).toContain('href="/cart"')
  expect(html).toContain("https://cdn.example.com/x.png")
  expect(html).toContain("color:red")
})
