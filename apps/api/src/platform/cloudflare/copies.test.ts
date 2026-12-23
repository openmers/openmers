import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { openTestDb, startWorkerScript } from "@openmers/test-utils"
import { build } from "esbuild"
import { expect, it } from "vitest"
import { openNodeSqlite } from "../node/sqlite"

it("copies D1 into the object that serves the request, and throws the copy away", async () => {
  const file = openTestDb({ file: true })
  const shop = openNodeSqlite(file.path)
  shop.write.exec(`
    INSERT INTO channels (public_id, code, langs, currencies, default_currency, created_at, updated_at)
      VALUES ('chn_1', 'main', '["en"]', '["USD"]', 'USD', 0, 0);
    INSERT INTO catalog_fts (rowid, name) VALUES (3, 'Çekirdek kahve');
    INSERT INTO settings (scope, key, value, created_at, updated_at) VALUES ('global', 'a.b', '1', 0, 0);
    INSERT INTO audit_log (public_id, actor_type, action, created_at) VALUES ('aud_1', 'system', 'x', 0);
  `)
  shop.write.pragma("wal_checkpoint(TRUNCATE)")
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("./copies.fixture.ts", import.meta.url))],
    bundle: true,
    write: false,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["workerd"],
    external: ["node:*"],
  })
  const worker = await startWorkerScript({
    source: { script: bundle.outputFiles[0]?.text ?? "" },
    objects: { ROOM: "RoomObject" },
    database: readFileSync(file.path),
  })
  try {
    const response = await fetch(worker.url)
    expect(await response.json()).toEqual({
      second: true,
      changed: [1, 0, 1],
      failed: "refused",
      read: [[{ code: "trial" }], [{ id: 3 }, { id: 7 }], [{ n: 1 }], [{ n: 0 }]],
      left: [],
    })
  } finally {
    await worker.dispose()
    shop.close()
    file.close()
  }
})
