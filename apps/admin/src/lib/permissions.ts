import { useQuery } from "@tanstack/react-query"
import type { NavItem } from "./nav"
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
    /** `false` until the session is known, e.g. right after a channel switch. */
    ready: data !== undefined,
    /** Nav entries and the screens behind them. */
    canOpen: (item: Pick<NavItem, "permission" | "global">) =>
      can(item.global ? globalPermissions : permissions, item.permission),
    permissions: permissions ?? [],
    globalPermissions: globalPermissions ?? [],
    can: (permission?: string) => can(permissions, permission),
    canGlobal: (permission?: string) => canGlobal(globalPermissions, permission),
  }
}
