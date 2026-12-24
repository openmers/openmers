import { Button, Text } from "@openmers/ui"
import type { TextVariable } from "@openmers/ui/rich-text-editor"
import { m } from "../paraglide/messages.js"

/** Above the editor: a click puts the variable where the cursor is. */
export function VariableList({
  variables,
  onPick,
}: {
  variables: readonly TextVariable[]
  onPick: (name: string) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{m.variables()}</legend>
      <div className="flex flex-wrap gap-1">
        {variables.map(({ name, label }) => (
          <Button
            key={name}
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onPick(name)}
          >
            {label}
          </Button>
        ))}
      </div>
      <Text size="small" className="text-muted-foreground">
        {m.click_one_or_type_in_the_text_customers()}
      </Text>
    </fieldset>
  )
}
