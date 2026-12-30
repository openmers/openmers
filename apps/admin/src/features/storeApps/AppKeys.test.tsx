import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const icon = { glyph: "message", color: "blue" }
const HOST = "api.example.com"
const service = (key: string, label: string | null, ready: boolean) => ({
  host: HOST,
  key,
  label,
  ready,
  optional: true,
})

it("asks for each key of an app by its label and says which are saved", async () => {
  const { callsTo } = mockApi({
    "admin.me": me(["apps:read", "apps:write"]),
    "admin.storeApps.list": () => ({
      available: true,
      items: [
        {
          key: "texts",
          name: "Texts",
          icon,
          description: "",
          enabled: true,
          currentVersion: 1,
          permissions: [],
          hasPage: true,
          health: { state: "ok", error: null, unused: false },
          source: null,
          liveDraft: "sad_9",
          drafts: [],
        },
      ],
    }),
    "admin.storeApps.drafts.review": () => ({
      services: [service("SMS_USER", "User name", true), service("SMS_PASSWORD", null, false)],
    }),
    "admin.serviceKeys.save": () => ({ ok: true }),
  })
  renderApp("/settings/apps/texts/keys")
  expect(await screen.findByLabelText("User name")).toBeInTheDocument()
  expect(screen.getByText("Not entered")).toBeInTheDocument()
  const field = screen.getByLabelText("SMS_PASSWORD")
  await userEvent.type(field, "secret-1")
  const form = field.closest("form") as HTMLElement
  await userEvent.click(within(form).getByRole("button", { name: "Save key" }))
  await vi.waitFor(() =>
    expect(callsTo("admin.serviceKeys.save")[0]?.input).toEqual({
      name: "SMS_PASSWORD",
      hosts: [HOST],
      value: "secret-1",
    }),
  )
})
