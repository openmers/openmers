import { createDefaultChannel, createFirstAdmin, loadChannels } from "@openmers/core"
import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { createNodePlatform } from "../platform/node"
import { openNodeSqlite } from "../platform/node/sqlite"
import { backgroundAdminContext } from "./background"

const NOW = 1_700_000_000_000

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("backgroundAdminContext", () => {
  it("loads an admin whose session version was bumped", async () => {
    const file = openTestDb({ file: true })
    const sqlite = openNodeSqlite(file.path)
    const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
    closers.push(() => {
      platform.close()
      file.close()
    })
    await createDefaultChannel(
      platform,
      { publicId: "chn_main", code: "main", domain: "x.test" },
      NOW,
    )
    const [channel] = await loadChannels(platform)
    if (!channel) throw new Error("no channel")
    await createFirstAdmin(
      platform,
      { name: "Owner", email: "o@example.com", passwordHash: "s:h" },
      NOW,
    )
    sqlite.write.prepare(`UPDATE "admin_users" SET "session_version" = 1`).run()

    const context = await backgroundAdminContext(platform, {
      adminUserId: 1,
      channelId: channel.id,
      now: NOW,
    })
    expect(context?.admin?.email).toBe("o@example.com")
  })
})
