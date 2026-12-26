import { Avatar } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex gap-3">
      <Avatar fallback="AL" size="large" />
      <Avatar fallback="GH" />
    </div>
  )
}
