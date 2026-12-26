/**
 * Libraries a page of an app may import beside its own files. The versions are pinned with the admin's own
 * packages; each one is loaded only for a page that asks for it. A new one needs an entry in
 * `apps/admin/src/appFrame/libraries.ts` too.
 */
export const APP_LIBRARIES = {
  "@editorjs/editorjs": "block editor, plain JS: new EditorJS({ holder: element, data, tools })",
  "@editorjs/header": "heading block",
  "@editorjs/list": "list block, checklists too",
  "@editorjs/quote": "quote block",
  "@editorjs/table": "table block",
  "@editorjs/delimiter": "divider block",
  "@editorjs/image":
    "image block; config.uploader.uploadByFile answers { success: 1, file: { url } }",
  recharts: "charts as React components",
  "qrcode.react": "QR codes: QRCodeSVG",
  nanostores: "stores for state that components far apart share: atom, map, computed",
  "@nanostores/react": "useStore($store) for the stores above",
} as const

/** Those that work in a view of the shop too, whose code runs without a document; `packages/app-view` provides them. */
export const SHOP_LIBRARIES: readonly string[] = ["qrcode.react", "nanostores", "@nanostores/react"]

export type AppLibrary = keyof typeof APP_LIBRARIES

export const isAppLibrary = (name: string): name is AppLibrary => Object.hasOwn(APP_LIBRARIES, name)
