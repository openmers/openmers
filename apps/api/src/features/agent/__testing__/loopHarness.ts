import { admin } from "@openmers/contract"
import {
  appendAgentMessage,
  createAgentSession,
  createDefaultChannel,
  findAgentSession,
  lockAgentSession,
} from "@openmers/core"
import { createAdminUser, openTestDb } from "@openmers/test-utils"
import { afterEach } from "vitest"
import { createNodePlatform } from "../../../platform/node"
import { openNodeSqlite } from "../../../platform/node/sqlite"
import { agentTools } from "../tools/registry"

export const NOW = 1_700_000_000_000
const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})
export async function started(text: string) {
  const file = openTestDb({ file: true })
  const sqlite = openNodeSqlite(file.path)
  const platform = createNodePlatform({ sqlite, now: () => NOW, kek: "test-kek" })
  closers.push(() => {
    platform.close()
    file.close()
  })
  await createDefaultChannel(platform, { publicId: "chn_main", code: "main" }, NOW)
  await createAdminUser(sqlite.write, {
    id: 1,
    publicId: "adm_a",
    name: "A",
    email: "a@example.com",
    now: NOW,
  })
  const publicId = await createAgentSession(
    platform,
    { adminUserId: 1, channelId: 1, title: "t", model: null },
    NOW,
  )
  const session = await findAgentSession(platform, { publicId, adminUserId: 1 })
  if (!session) throw new Error("no session")
  const held = { sessionId: session.id, token: "tok" }
  await lockAgentSession(platform, { id: session.id, token: "tok" }, NOW)
  await appendAgentMessage(
    platform,
    held,
    { role: "user", content: { role: "user", content: text } },
    NOW,
  )
  return { platform, held, publicId, sqlite }
}
export const tools = agentTools(admin)
