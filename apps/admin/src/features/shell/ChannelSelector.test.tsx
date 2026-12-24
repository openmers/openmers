import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ADMIN_MODE_STORAGE_KEY } from "../../lib/adminMode"
import { $channel, CHANNEL_STORAGE_KEY } from "../../lib/channel"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

beforeEach(() => localStorage.setItem(ADMIN_MODE_STORAGE_KEY, "agent"))
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  $channel.set("")
})

const channels = () => [
  { id: "chn_main", code: "main", defaultCurrency: "USD", defaultLang: "en", isDefault: true },
  { id: "chn_eu", code: "eu", defaultCurrency: "EUR", defaultLang: "de", isDefault: false },
]

describe("ChannelSelector", () => {
  it("switches the channel in the host bar, persists it and refetches with the new header", async () => {
    const api = mockApi({
      "admin.me": me(["products:read", "channels:read"]),
      "admin.channels.list": channels,
    })
    const fetchMock = vi.mocked(globalThis.fetch)
    const listHeaders = () =>
      fetchMock.mock.calls
        .filter(([url]) => String(url).includes("channels/list"))
        .map(([, init]) => new Headers(init?.headers).get("x-openmers-channel"))
    const user = userEvent.setup()
    renderApp("/")

    const trigger = await screen.findByRole("combobox", { name: "Channel" })
    await waitFor(() => expect(trigger).toBeEnabled())
    await user.click(trigger)
    await user.click(await screen.findByRole("option", { name: "eu (EUR)" }))

    expect($channel.get()).toBe("eu")
    expect(localStorage.getItem(CHANNEL_STORAGE_KEY)).toBe("eu")
    await waitFor(() => expect(listHeaders().at(-1)).toBe("eu"))
    expect(listHeaders()[0]).toBeNull()
    expect(api.callsTo("admin.channels.list").length).toBeGreaterThan(1)
  })

  it("reads the data again when the channel is changed from elsewhere", async () => {
    const api = mockApi({
      "admin.me": me(["products:read", "channels:read"]),
      "admin.channels.list": channels,
    })
    renderApp("/")
    await screen.findByRole("combobox", { name: "Channel" })
    const before = api.callsTo("admin.channels.list").length
    act(() => $channel.set("eu"))
    await waitFor(() => expect(api.callsTo("admin.channels.list").length).toBeGreaterThan(before))
    expect(screen.getByRole("combobox", { name: "Channel" })).toHaveTextContent("eu (EUR)")
  })

  it("is absent without channels:read and does not call the list", async () => {
    const api = mockApi({ "admin.me": me(["products:read"]) })
    renderApp("/")

    await screen.findByRole("button", { name: "User menu" })
    expect(screen.queryByRole("combobox", { name: "Channel" })).not.toBeInTheDocument()
    expect(api.callsTo("admin.channels.list")).toHaveLength(0)
  })

  it("shows an inline error when the channel list fails", async () => {
    mockApi({
      "admin.me": me(["products:read", "channels:read"]),
      "admin.channels.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/")

    expect(await screen.findByRole("alert")).toHaveTextContent("Channels unavailable")
    expect(screen.getByRole("combobox", { name: "Channel" })).toBeDisabled()
  })
})
