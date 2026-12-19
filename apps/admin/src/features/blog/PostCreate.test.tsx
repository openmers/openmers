import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const PERMS = ["pages:read", "pages:write", "channels:read", "media:read"]

const handlers = (override: Record<string, () => unknown>) => ({
  "admin.me": me(PERMS),
  "admin.channels.list": () => [],
  "admin.media.list": () => ({ items: [], nextCursor: null }),
  "admin.postTags.list": () => ({ items: [], nextCursor: null }),
  ...override,
})

describe("PostCreate query failures", () => {
  it.each([
    ["admin.media.list", "Forbidden"],
    ["admin.channels.list", "Forbidden"],
    ["admin.postTags.list", "Forbidden"],
  ])("shows an error and disables Create when %s fails", async (path, _name) => {
    mockApi(
      handlers({
        [path]: () => {
          throw new ApiFail("FORBIDDEN", 403)
        },
      }),
    )
    renderApp("/blog/new?embedded=1")

    expect(
      await screen.findByText("You do not have permission for this action."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled()
  })
})
