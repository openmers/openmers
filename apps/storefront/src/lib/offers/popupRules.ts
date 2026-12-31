export type PopupRules = {
  after: number | null
  scroll: number | null
  exit: boolean
  add: boolean
  again: "always" | "visit" | "days" | "never"
  days: number
  sources: string[]
  device: "all" | "desktop" | "mobile"
  visitors: "all" | "new" | "returning"
  teaser: boolean
  reminder: boolean
  type: string
  prizes: string[]
}

/** What this browser remembers of one pop-up. */
export type PopupMemory = {
  /** Last time it was closed or used. */
  at?: number
  visit?: string
  /** Signed up, or answered what was asked. */
  done?: boolean
  code?: string | null
  expiresAt?: number | null
}

export type PopupVisitor = {
  now: number
  /** Changes with every visit. */
  visit: string
  isNew: boolean
  desktop: boolean
  /** Where the visit came from: utm_source and the referring site. */
  source: string
}

const DAY_MS = 86_400_000

/** Whether it may open for this visitor; when is up to its triggers. */
export function mayOpen(rules: PopupRules, memory: PopupMemory, visitor: PopupVisitor): boolean {
  if (rules.device !== "all" && (rules.device === "desktop") !== visitor.desktop) return false
  if (rules.visitors !== "all" && (rules.visitors === "new") !== visitor.isNew) return false
  const from = visitor.source.toLowerCase()
  if (rules.sources.length > 0 && !rules.sources.some((one) => from.includes(one.toLowerCase()))) {
    return false
  }
  if (memory.at === undefined) return true
  // an age is asked again after its days, a sign-up never
  if (memory.done && rules.type !== "age") return false
  switch (rules.again) {
    case "always":
      return true
    case "visit":
      return memory.visit !== visitor.visit
    case "days":
      return visitor.now - memory.at >= rules.days * DAY_MS
    default:
      return false
  }
}

/** Whether the code it gave still stands on the page. */
export const remembers = (rules: PopupRules, { code, expiresAt }: PopupMemory, now: number) =>
  Boolean(rules.reminder && code && (!expiresAt || expiresAt > now))

/** How far to turn the wheel so that the slice comes to rest under the pointer. */
export const turnTo = (slice: number, angle: number, turns = 5): number =>
  turns * 360 - (slice + 0.5) * angle
