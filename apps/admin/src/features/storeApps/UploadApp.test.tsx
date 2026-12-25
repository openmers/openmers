import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const folder = (files: Record<string, string>) =>
  Object.entries(files).map(([name, text]) => {
    const file = new File([text], name.split("/").at(-1) ?? "")
    Object.defineProperty(file, "webkitRelativePath", { value: `Depot Notes/${name}` })
    Object.defineProperty(file, "text", { value: async () => text })
    return file
  })

describe("uploading an app", () => {
  it("turns a folder into a draft, without what an editor adds and without old files", async () => {
    const { callsTo } = mockApi({
      "admin.me": me(["apps:read", "apps:write"]),
      "admin.apps.list": () => ({ items: [] }),
      "admin.storeApps.drafts.review": () => ({ files: [{ name: "run.js", bytes: 3 }] }),
      "admin.storeApps.list": () => ({ available: true, items: [] }),
      "admin.storeApps.drafts.create": () => ({ id: "sad_1" }),
      "admin.storeApps.drafts.files.write": () => ({ revision: 5, problems: [] }),
    })
    const { router } = renderApp("/settings/apps?embedded=1")
    const input = await screen.findByLabelText("Folder of the app")
    await userEvent.upload(input, folder({ "add.js": "1" }))
    expect(await screen.findByText("This folder has no app.json.")).toBeInTheDocument()
    await userEvent.upload(
      input,
      folder({
        "app.json": "{}",
        "parts/row.tsx": "row",
        "package.json": "{}",
        "README.md": "hi",
        "node_modules/x/index.js": "x",
        ".git/a.json": "x",
        "openmers.d.ts": "x",
      }),
    )
    await waitFor(() => expect(router.state.location.pathname).toContain("drafts/sad_1"))
    expect(callsTo("admin.storeApps.drafts.create")[0]?.input).toEqual({ key: "depot-notes" })
    expect(callsTo("admin.storeApps.drafts.files.write").map(({ input }) => input)).toEqual([
      {
        id: "sad_1",
        files: [
          { name: "app.json", text: "{}" },
          { name: "parts/row.tsx", text: "row" },
          { name: "run.js", text: null },
        ],
      },
    ])
  })
})
