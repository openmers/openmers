import { cn } from "@openmers/ui"
import MarkdownIt from "markdown-it"
import type { MouseEvent } from "react"
import { adminHref, stripAdminBase } from "../../lib/basePath"
import { showAdminScreen } from "./adminScreen"
import { isAdminPath } from "./hostSearch"

// Raw HTML is shown as text and unsafe links are refused by the parser. No images: the browser would load one
// by itself, and an address the model was talked into could carry shop data out.
const md = new MarkdownIt({ html: false, linkify: true, breaks: true }).disable("image")

md.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  const token = tokens[index]
  const href = String(token?.attrGet("href") ?? "")
  if (href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/admin/")) {
    token?.attrSet("href", adminHref(href))
  }
  token?.attrSet("target", "_blank")
  token?.attrSet("rel", "noopener noreferrer")
  return self.renderToken(tokens, index, options)
}

/** A link to an admin screen opens beside the chat; with a modifier key it stays a normal link. */
function openBeside(event: MouseEvent<HTMLElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest("a")
  if (!link || link.origin !== window.location.origin) return
  const path = stripAdminBase(link.pathname + link.search + link.hash)
  if (!isAdminPath(path)) return
  event.preventDefault()
  showAdminScreen(path)
}

/** What the agent wrote, with its lists, tables and links. */
export function ChatMarkdown({ children }: { children: string }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: Enter on a link is a click too
    <div
      onClick={openBeside}
      className={cn(
        "flex flex-col gap-2 overflow-x-auto break-words",
        "[&_a]:text-info-foreground [&_a]:underline [&_strong]:font-medium",
        "[&_h1]:font-medium [&_h2]:font-medium [&_h3]:font-medium [&_h4]:font-medium",
        "[&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5",
        "[&_code]:rounded [&_code]:bg-secondary [&_code]:px-1 [&_code]:font-mono",
        "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-secondary [&_pre]:p-2",
        "[&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:text-start",
      )}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it escapes raw HTML (html: false)
      dangerouslySetInnerHTML={{ __html: md.render(children) }}
    />
  )
}
