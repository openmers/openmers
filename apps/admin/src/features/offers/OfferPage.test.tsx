import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { $sideAsk, $sideChat, closeSideChat } from "../builder/sideChatState"

afterEach(() => {
  vi.unstubAllGlobals()
  closeSideChat()
})

const banner = (change = {}) => ({
  publicId: "off_1",
  kind: "banner",
  name: "New Year",
  status: "draft",
  startsAt: null,
  endsAt: null,
  config: {
    text: "Gifts for everyone",
    code: "",
    buttonLabel: "",
    countdown: { kind: "none", until: null, minutes: 15 },
    decor: "snow",
    size: "normal",
    place: "top",
  },
  audience: {
    pages: [],
    paths: [],
    hiddenPaths: [],
    device: "all",
    visitors: "all",
    countries: [],
    langs: [],
  },
  stats: { views: 12, clicks: 3, closes: 0, signups: 0 },
  createdAt: 1,
  updatedAt: 1,
  ...change,
})
const all = me(["promotions:read", "promotions:write", "agent:use"])

it("saves only what was changed, then asks before it goes live", async () => {
  let state = banner()
  const api = mockApi({
    "admin.me": all,
    "admin.offers.get": () => state,
    "admin.offers.update": () => (state = banner({ updatedAt: 2 })),
    "admin.offers.publish": () => (state = banner({ status: "live", updatedAt: 3 })),
  })
  const user = userEvent.setup()
  renderApp("/offers/banner/off_1?embedded=1")
  expect(await screen.findByText("12 views · 3 clicks in 30 days")).toBeInTheDocument()
  await user.type(screen.getByLabelText("Code to copy"), "NEW")
  expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes")
  await user.click(screen.getByRole("button", { name: "Visibility" }))
  await user.click(screen.getByRole("checkbox", { name: "Home" }))
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled()
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(api.callsTo("admin.offers.update")[0]?.input).toEqual({
      publicId: "off_1",
      config: { code: "NEW" },
      audience: { pages: ["home"] },
    }),
  )
  await waitFor(() => expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled())
  await user.click(screen.getByRole("button", { name: "Publish" }))
  const dialog = await screen.findByRole("alertdialog")
  expect(dialog).toHaveTextContent("Visitors see it at once.")
  await user.click(within(dialog).getByRole("button", { name: "Publish" }))
  expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument()
})

it("hands a part picked in the preview to the assistant beside the page", async () => {
  mockApi({ "admin.me": all, "admin.offers.get": () => banner() })
  const user = userEvent.setup()
  renderApp("/offers/banner/off_1?embedded=1")
  const frame = await screen.findByTitle<HTMLIFrameElement>("Store preview")
  expect(frame.src).toContain("om_offer=off_1")
  await user.click(screen.getByRole("button", { name: "Select a part" }))
  expect(screen.getByText("Now tap the part to change")).toBeInTheDocument()
  const selector = '[data-offer="off_1"] [data-offer-part="text"]'
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        source: frame.contentWindow,
        origin: new URL(frame.src).origin,
        data: { type: "openmers:pick", selector, text: "Gifts for everyone", path: "/" },
      }),
    )
  })
  expect($sideChat.get().open).toBe(true)
  expect($sideAsk.get().element).toEqual({ selector, text: "Gifts for everyone", path: "/" })
  await user.click(screen.getByRole("button", { name: "Make it festive" }))
  expect($sideAsk.get()).toMatchObject({ text: "Make it festive" })
})

it("makes a draft from a ready one and opens it", async () => {
  const api = mockApi({
    "admin.me": all,
    "admin.offers.get": () => banner(),
    "admin.offers.create": () => banner(),
    "admin.offers.kinds": () => ({
      items: [
        {
          kind: "banner",
          settings: {},
          templates: [{ id: "newYear", name: "New Year", config: { text: "Gifts" } }],
        },
      ],
    }),
  })
  const user = userEvent.setup()
  renderApp("/offers/banner/new?embedded=1")
  await user.click(await screen.findByRole("button", { name: "New Year" }))
  expect(await screen.findByTitle("Store preview")).toBeInTheDocument()
  expect(api.callsTo("admin.offers.create")[0]?.input).toEqual({
    kind: "banner",
    name: "New Year",
    config: { text: "Gifts" },
  })
})

it("shows the way through a pop-up, and the chosen step in the preview", async () => {
  const config = {
    type: "signup",
    heading: "10% off",
    afterSeconds: 5,
    onExit: true,
    prizes: [],
    answers: [],
    sources: [],
    products: [],
    countdown: { kind: "none", until: null, minutes: 15 },
  }
  mockApi({
    "admin.me": all,
    "admin.offers.get": () =>
      banner({
        kind: "popup",
        config,
        stats: { views: 12, clicks: 0, closes: 0, signups: 4 },
      }),
  })
  const user = userEvent.setup()
  renderApp("/offers/popup/off_1?embedded=1")
  expect(await screen.findByText("12 views · 4 sign-ups in 30 days")).toBeInTheDocument()
  const flow = screen.getByRole("list", { name: "Flow" })
  expect(within(flow).getAllByRole("listitem")).toHaveLength(6)
  await user.click(screen.getByRole("button", { name: /5 s after the page opens/ }))
  // an empty number means it does not open that way
  await user.clear(screen.getByLabelText("Seconds after the page opens"))
  expect(screen.getByRole("button", { name: "Save" })).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Window" }))
  await user.click(screen.getByRole("button", { name: "Open After the sign-up" }))
  const step = () =>
    new URL(screen.getByTitle<HTMLIFrameElement>("Store preview").src).searchParams.get("om_step")
  expect(step()).toBe("success")
  await user.click(screen.getByRole("button", { name: "Tell the assistant" }))
  expect($sideAsk.get().text).toBe('In the step "After the sign-up": ')
  await user.click(screen.getByRole("button", { name: /Back to the flow/ }))
  expect(screen.getByRole("list", { name: "Flow" })).toBeVisible()
})
