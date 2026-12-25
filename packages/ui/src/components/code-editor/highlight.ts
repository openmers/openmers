export type CodeLanguage = "html" | "javascript" | "json"
export type Kind = "variable" | "comment" | "tag" | "attribute" | "string" | "keyword" | "number"
export type Token = { text: string; kind?: Kind }

// The first group that matches names the colour; anything between matches stays plain.
const VARIABLE = String.raw`(?<variable>\{\{[^{}\n]*\}\})`
const QUOTED = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`
const NUMBER = String.raw`(?<number>\b\d+(?:\.\d+)?\b)`

const TEXT = new RegExp(
  String.raw`${VARIABLE}|(?<comment><!--[\s\S]*?(?:-->|$)|<![a-z][^>]*>)|(?<tag><\/?[a-z][\w:-]*(?:"[^"]*"|'[^']*'|[^"'<>])*>?)`,
  "gi",
)
const INSIDE_TAG = new RegExp(
  String.raw`(?<string>"[^"]*"|'[^']*')|${VARIABLE}|(?<tag>^<\/?[\w:-]+|\/?>$)|(?<attribute>[\w:@-]+(?=\s*=))`,
  "g",
)
const INSIDE_STRING = new RegExp(String.raw`${VARIABLE}|(?<string>(?:(?!\{\{)[\s\S])+|\{\{)`, "g")
const SCRIPT = new RegExp(
  String.raw`(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(?<string>${QUOTED}|\x60(?:\\.|[^\x60\\])*\x60)|(?<keyword>\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)\b)|${NUMBER}`,
  "g",
)
const JSON_TEXT = new RegExp(
  String.raw`(?<attribute>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<string>${QUOTED})|(?<keyword>\b(?:true|false|null)\b)|${NUMBER}`,
  "g",
)

function scan(code: string, pattern: RegExp): Token[] {
  const tokens: Token[] = []
  let end = 0
  for (const match of code.matchAll(pattern)) {
    if (match.index > end) tokens.push({ text: code.slice(end, match.index) })
    const kind = Object.entries(match.groups ?? {}).find(([, text]) => text !== undefined)?.[0]
    tokens.push({ text: match[0], kind: kind as Kind })
    end = match.index + match[0].length
  }
  if (end < code.length) tokens.push({ text: code.slice(end) })
  return tokens
}

/** Looks once more into the pieces of one kind. */
function inside(tokens: Token[], kind: Kind, pattern: RegExp): Token[] {
  return tokens.flatMap((token) => (token.kind === kind ? scan(token.text, pattern) : [token]))
}

/** The code as lines of coloured pieces; joined they are the code again. */
export function highlight(code: string, language: CodeLanguage): Token[][] {
  const tokens =
    language === "html"
      ? inside(inside(scan(code, TEXT), "tag", INSIDE_TAG), "string", INSIDE_STRING)
      : scan(code, language === "json" ? JSON_TEXT : SCRIPT)
  const lines: Token[][] = [[]]
  for (const { text, kind } of tokens) {
    text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([])
      if (part) lines.at(-1)?.push({ text: part, kind })
    })
  }
  return lines
}

const LINE_END =
  /<(?:br|hr)\s*\/?>|<\/(?:p|div|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|blockquote|section|style|head|body)>|<(?:ul|ol|table|thead|tbody|tr)(?:\s[^<>]*)?>/gi

/** HTML written on one line gets a line per block; browsers and mail readers show it the same. */
export function breakLines(html: string): string {
  if (html.includes("\n") || /<(?:pre|textarea)\b/i.test(html)) return html
  return html.replace(LINE_END, "$&\n").trimEnd()
}
