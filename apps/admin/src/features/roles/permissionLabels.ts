const GROUPS: Record<string, string> = {
  admins: "Staff accounts",
  agent: "AI agent",
  apiKeys: "API keys",
  audit: "Audit log",
  media: "Media library",
  outbox: "Background jobs",
  pages: "Pages and blog",
  secrets: "Service keys and passwords",
  settings: "Store settings",
}

const ACTIONS: Record<string, string> = {
  read: "View",
  write: "Edit",
  read_pii: "See full e-mail and phone",
  "agent:use": "Chat with the agent",
  "agent:publish": "Publish agent drafts",
}

const words = (text: string) => {
  const spaced = text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** `orders` -> `Orders`; app permissions without an entry here fall back to their own code. */
export const groupLabel = (prefix: string) => GROUPS[prefix] ?? words(prefix)

/** `orders:read` -> `View`. */
export function permissionLabel(permission: string): string {
  const action = permission.slice(permission.indexOf(":") + 1)
  return ACTIONS[permission] ?? ACTIONS[action] ?? words(action)
}
