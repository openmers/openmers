import { expect, it, vi } from "vitest"
import { fromFrame, hostAppFrame, type ToFrame } from "./appFrame"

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

/** A page around the frame, and the window of the frame inside it. */
function around() {
  const listeners: ((event: unknown) => void)[] = []
  vi.stubGlobal("window", {
    addEventListener: (_: string, listen: (event: unknown) => void) => listeners.push(listen),
    removeEventListener: () => listeners.splice(0),
  })
  const sent: ToFrame[] = []
  const view = { postMessage: (message: ToFrame) => sent.push(message) }
  const iframe = { contentWindow: [view] } as unknown as HTMLIFrameElement
  const ready = async () => {
    for (const listen of listeners) listen({ source: view, data: { type: "openmers:app:ready" } })
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { iframe, sent, ready }
}
const page = { entry: "a.tsx", modules: { "a.tsx": "" } }

it("asks for the first data at once and hands it over with the scripts", async () => {
  const { iframe, sent, ready } = around()
  const run = vi.fn(async (_: string, input: unknown) => ({ got: input }))
  hostAppFrame(iframe, { page: Promise.resolve(page), props: { lang: "en" }, load: "look", run })
  expect(run).toHaveBeenCalledWith("look", { lang: "en" })
  await ready()
  const props = { lang: "en", loaded: { got: { lang: "en" } } }
  expect(sent).toEqual([
    { type: "openmers:app:hello" },
    expect.objectContaining({ type: "openmers:app:load", ...page, props }),
  ])
})

it("tells the frame when the first data failed, and nothing when the app is gone", async () => {
  const { iframe, sent, ready } = around()
  const run = () => Promise.reject(new Error("Closed today"))
  hostAppFrame(iframe, { page, load: "look", run })
  await ready()
  expect(sent.at(-1)).toMatchObject({ type: "openmers:app:load", problem: "Closed today" })
  const gone = around()
  hostAppFrame(gone.iframe, { page: Promise.resolve(null), run })
  await gone.ready()
  expect(gone.sent).toEqual([{ type: "openmers:app:hello" }])
})
