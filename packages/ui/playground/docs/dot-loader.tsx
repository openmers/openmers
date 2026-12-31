import { DotLoader, GlintText } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <DotLoader />
      <GlintText className="text-sm">Thinking</GlintText>
    </div>
  )
}
