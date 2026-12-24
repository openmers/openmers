import { Extension } from "@tiptap/core"
import { exitSuggestion, Suggestion, type SuggestionProps } from "@tiptap/suggestion"
import type { TextVariable } from "./variableChips"

export type OpenMenu = {
  items: TextVariable[]
  pick: (variable: TextVariable) => void
  close: () => void
  /** Where the `@` is on the screen. */
  at: DOMRect | null
}

/** Offers the variables when `@` is typed; the list itself is drawn by `VariableMenu`. */
export function variableMenu(
  variables: readonly TextVariable[],
  show: (menu: OpenMenu | null) => void,
  onKey: { current: (key: string) => boolean },
) {
  const open = (props: SuggestionProps<TextVariable, TextVariable>) =>
    show({
      items: props.items,
      pick: props.command,
      close: () => exitSuggestion(props.editor.view),
      at: props.clientRect?.() ?? null,
    })
  return Extension.create({
    name: "variableMenu",
    addProseMirrorPlugins() {
      return [
        Suggestion<TextVariable, TextVariable>({
          editor: this.editor,
          char: "@",
          items: ({ query }) =>
            variables.filter(({ label }) => label.toLowerCase().includes(query.toLowerCase())),
          command: ({ editor, range, props }) =>
            editor.chain().focus().insertContentAt(range, { type: "variable", attrs: props }).run(),
          render: () => ({
            onStart: open,
            onUpdate: open,
            onExit: () => show(null),
            onKeyDown: ({ event }) => onKey.current(event.key),
          }),
        }),
      ]
    },
  })
}
