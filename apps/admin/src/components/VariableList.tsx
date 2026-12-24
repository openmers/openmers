import { Button, Text } from "@openmers/ui"
import type { TextVariable } from "@openmers/ui/rich-text-editor"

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
      <legend className="sr-only">Variables</legend>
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
        Click one or type @ in the text. Customers see the real value in its place.
      </Text>
    </fieldset>
  )
}
