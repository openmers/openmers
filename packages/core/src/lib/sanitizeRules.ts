// Allow-list HTML sanitizer for rich-text fields saved from an admin editor. It rebuilds allowed
// tags and attributes from tokens instead of filtering the input, so unknown markup is dropped.
// Plain text without tags passes through unchanged.

export const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "a",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "img",
  "span",
])

export const VOID_TAGS = new Set(["br", "img"])

// Elements whose whole content is dropped, not just the tag.
export const DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "template",
  "noscript",
  "textarea",
  "title",
  "xmp",
  "plaintext",
  "noembed",
  "noframes",
])

export const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
}

export const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\))$/i
export const TEXT_ALIGN = new Set(["left", "right", "center", "justify"])
export const LINK_SCHEMES = new Set(["http", "https", "mailto", "tel"])
export const IMAGE_SCHEMES = new Set(["http", "https"])
