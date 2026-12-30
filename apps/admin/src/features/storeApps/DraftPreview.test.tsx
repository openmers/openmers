import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

vi.mock("./AppFrame", () => ({
  AppFrame: ({ onOpen }: { onOpen: (path: string) => void }) => (
    <button type="button" onClick={() => onOpen("/keys")}>
      Enter the keys
    </button>
  ),
}))
afterEach(() => vi.unstubAllGlobals())

it("says that a new app is applied before its keys are entered", async () => {
  mockApi({
    "admin.me": me(["apps:read", "apps:write"]),
    "admin.storeApps.drafts.review": () => ({
      id: "sad_1",
      app: { key: "texts", name: "Texts", icon: { glyph: "message", color: "blue" } },
      status: "open",
      revision: 1,
      liveVersion: null,
      outdated: false,
      problems: [],
      files: [],
      changes: [],
      permissions: { added: [], removed: [], kept: [] },
      functions: [],
      events: [],
      schedules: [],
      hasPage: true,
      services: [],
      checkout: null,
      storefront: null,
      buyers: { orderInfo: false, mail: false, credit: null },
      source: null,
    }),
    "admin.storeApps.page": () => ({
      name: "Texts",
      entry: "page",
      modules: {},
      uploads: false,
      load: null,
    }),
  })
  renderApp("/settings/apps/drafts/sad_1?embedded=1")
  expect(await screen.findByText(/The app is not live yet/)).toBeInTheDocument()
  await userEvent.click(await screen.findByRole("button", { name: "Enter the keys" }))
  expect(await screen.findByText(/Keys are entered once the app is applied/)).toBeInTheDocument()
})
