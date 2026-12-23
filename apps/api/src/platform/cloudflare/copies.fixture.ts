import { CopyError } from "@openmers/core"
import type { D1Binding } from "./bindings"
import { objectCopies } from "./copies"
import type { ObjectStorage } from "./sqlStorage"

type Env = { DB: D1Binding; ROOM: { idFromName(name: string): unknown; get(id: unknown): Room } }
type Room = { fetch(request: Request): Promise<Response> }

const all = (sql: string, ...params: unknown[]) => ({ sql, params })

// Bundled by `copies.test.ts`: a copy inside a real Durable Object, changed and thrown away.
export class RoomObject {
  constructor(
    readonly state: { storage: ObjectStorage },
    readonly env: Env,
  ) {}

  async fetch(): Promise<Response> {
    const copies = objectCopies(this.env.DB, this.state.storage)
    const copy = await copies.open()
    const second = await copies.open().catch((error) => error instanceof CopyError)
    const changed = await copy.atomic([
      all("UPDATE channels SET code = 'trial'"),
      all("UPDATE channels SET code = 'x' WHERE id = -1"),
      all("INSERT INTO catalog_fts (rowid, name) VALUES (?, ?)", 7, "Kahve"),
    ])
    const failed = await copy
      .atomic([
        all("DELETE FROM settings"),
        all(
          "INSERT INTO channel_domains (channel_id, domain, is_primary, created_at, updated_at) VALUES (999, 'x', 1, 0, 0)",
        ),
      ])
      .then(
        () => "kept",
        () => "refused",
      )
    const read = await copy.batch([
      all("SELECT code FROM channels"),
      all("SELECT rowid AS id FROM catalog_fts WHERE catalog_fts MATCH ? ORDER BY rowid", "kahve"),
      all("SELECT count(*) AS n FROM settings"),
      all("SELECT count(*) AS n FROM audit_log"),
    ])
    await copy.close()
    const left = [...this.state.storage.sql.exec("SELECT name FROM sqlite_master").raw()].flat()
    await (await copies.open()).close()
    return Response.json({ second, changed, failed, read, left })
  }
}

export default {
  fetch: (request: Request, env: Env) => env.ROOM.get(env.ROOM.idFromName("trial")).fetch(request),
}
