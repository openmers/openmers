import MarkdownIt from "markdown-it"

// Raw HTML never passes through (html: false) and unsafe links are rejected by validateLink.
const md = new MarkdownIt({ html: false, linkify: true })

/** Renders stored rich-text HTML as-is or Markdown for legacy plain bodies. */
export function renderContent(source: string): string {
  return source.trimStart().startsWith("<") ? source : md.render(source)
}

/** Render page Markdown to sanitized HTML for the admin preview. */
export function renderMarkdown(source: string): string {
  return md.render(source)
}
