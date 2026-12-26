import { Hint } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-2">
      <Hint>Shown to customers at checkout.</Hint>
      <Hint variant="error">Enter a name.</Hint>
    </div>
  )
}
