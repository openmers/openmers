import { type ComponentProps, type CSSProperties, useMemo, useState } from "react"
import { cn } from "../../utils/cn"
import { Copy } from "../copy"
import { breakLines, type CodeLanguage, highlight, type Kind } from "./highlight"

type Props = Omit<ComponentProps<"textarea">, "value" | "onChange" | "rows"> & {
  language: CodeLanguage
  value: string
  onChange: (code: string) => void
}

const COLOR: Record<Kind, string> = {
  variable: "text-magic-icon",
  comment: "text-code-comment",
  tag: "text-code-tag",
  attribute: "text-code-attribute",
  string: "text-code-string",
  keyword: "text-magic-icon",
  number: "text-warning-foreground",
}
// Both layers wrap at the same place only with the same text box.
const LAYER = "whitespace-pre-wrap wrap-break-word [tab-size:2]"

/**
 * Code to edit, with line numbers and colours. The coloured text lies under a textarea whose own
 * letters are clear, so typing, undo and screen readers work as in any text field.
 */
export function CodeEditor({ language, value, onChange, className, ...rest }: Props) {
  const [typed, setTyped] = useState<string>()
  const code = language === "html" && value !== typed ? breakLines(value) : value
  const lines = useMemo(() => highlight(code, language), [code, language])
  return (
    <div
      data-slot="code-editor"
      dir="ltr"
      className={cn(
        "group/code squircle relative flex min-h-40 w-full min-w-0 flex-col overflow-hidden rounded-(--radius-popover) bg-muted font-mono text-[1rem]/relaxed text-foreground transition-shadow duration-100 focus-within:shadow-(--elevation-input-focus) has-aria-invalid:shadow-(--elevation-input-error) md:text-sm/relaxed",
        className,
      )}
    >
      <div className="flex max-h-[70svh] min-h-0 grow flex-col overflow-y-auto [scrollbar-width:thin]">
        <div
          className="relative shrink-0 grow py-3 [--gutter:calc(var(--digits)*1ch+1.75rem)]"
          style={{ "--digits": String(lines.length).length } as CSSProperties}
        >
          <div aria-hidden className={cn(LAYER, "pointer-events-none")}>
            {lines.map((line, index) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: code lines are positional
                key={index}
                data-line={index + 1}
                className="relative min-h-[1lh] ps-(--gutter) pe-10 before:absolute before:inset-y-0 before:start-0 before:w-[calc(var(--gutter)-0.75rem)] before:text-end before:text-muted-foreground before:tabular-nums before:content-[attr(data-line)]"
              >
                {line.map(({ text, kind }, piece) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: pieces are positional
                  <span key={piece} className={kind && COLOR[kind]}>
                    {text}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <textarea
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            {...rest}
            value={code}
            onChange={(event) => {
              setTyped(event.target.value)
              onChange(event.target.value)
            }}
            className={cn(
              LAYER,
              "absolute inset-0 size-full resize-none overflow-hidden bg-transparent py-3 ps-(--gutter) pe-10 text-transparent caret-foreground outline-none selection:bg-info-icon/25 selection:text-transparent placeholder:text-placeholder disabled:cursor-not-allowed",
            )}
          />
        </div>
      </div>
      <Copy
        content={code}
        className="absolute end-2 top-2 rounded-(--radius-control) bg-background p-1.5 opacity-0 ring-1 ring-foreground/10 transition-opacity group-focus-within/code:opacity-100 group-hover/code:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
      />
    </div>
  )
}
