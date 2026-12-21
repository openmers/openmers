type Db = import("better-sqlite3").Database

const NOW = Date.UTC(2026, 0, 1, 12)

/** Give an admin a channel-scoped role carrying the listed permissions. */
export function grantPermissions(
  db: Db,
  adminId: number,
  channelId: number | null,
  permissions: readonly string[],
  now = NOW,
): void {
  const code = `test_${adminId}`
  const existing = db.prepare("SELECT id FROM roles WHERE code = ?").get(code) as
    | { id: number }
    | undefined
  const roleId =
    existing?.id ??
    Number(
      db
        .prepare(
          `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
           VALUES (?, ?, 'Test', 0, ?, ?)`,
        )
        .run(`rol_${code}`, code, now, now).lastInsertRowid,
    )
  if (!existing) {
    db.prepare(
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at) VALUES (?, ?, ?, ?)",
    ).run(adminId, roleId, channelId, now)
  }
  for (const permission of permissions) {
    db.prepare(
      "INSERT OR IGNORE INTO role_permissions (role_id, permission, created_at) VALUES (?, ?, ?)",
    ).run(roleId, permission, now)
  }
}
