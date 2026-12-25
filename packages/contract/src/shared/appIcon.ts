/** What a small app picks its icon from; the admin draws every one in the same way, `AppIcon` of `@openmers/ui`. */
export const APP_GLYPHS = [
  "bell",
  "blocks",
  "book",
  "calendar",
  "camera",
  "chart",
  "checklist",
  "clipboard",
  "clock",
  "file",
  "gift",
  "globe",
  "heart",
  "image",
  "key",
  "mail",
  "message",
  "package",
  "percent",
  "phone",
  "pin",
  "qr",
  "shield",
  "sparkles",
  "star",
  "store",
  "tag",
  "ticket",
  "truck",
  "users",
  "wrench",
] as const

export const APP_COLORS = [
  "orange",
  "red",
  "pink",
  "purple",
  "blue",
  "teal",
  "green",
  "yellow",
  "gray",
] as const

export type AppGlyph = (typeof APP_GLYPHS)[number]
export type AppColor = (typeof APP_COLORS)[number]
export type AppIconChoice = { glyph: AppGlyph; color: AppColor }

/** For an app that picked none. */
export const DEFAULT_APP_ICON: AppIconChoice = { glyph: "blocks", color: "gray" }
