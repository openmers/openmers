import { useQuery } from "@tanstack/react-query"
import { meQuery } from "./session"

/** UI-only check for hiding menu items and buttons; the API enforces the real permission. */
export function can(permissions: readonly string[] | undefined, permission?: string): boolean {
  return permission === undefined || (permissions?.includes(permission) ?? false)
}

/** Only permissions held on every channel pass; installation-wide settings need these. */
export function canGlobal(
  globalPermissions: readonly string[] | undefined,
  permission?: string,
): boolean {
  return permission === undefined || (globalPermissions?.includes(permission) ?? false)
}

export function usePermissions() {
  const { data } = useQuery(meQuery())
  const permissions = data?.permissions
  const globalPermissions = data?.globalPermissions
  return {
    permissions: permissions ?? [],
    globalPermissions: globalPermissions ?? [],
    can: (permission?: string) => can(permissions, permission),
    canGlobal: (permission?: string) => canGlobal(globalPermissions, permission),
  }
}
