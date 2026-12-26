import { ProgressRing, Text } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex items-center gap-2">
      <ProgressRing value={3} max={5} />
      <Text>3 of 5 packed</Text>
    </div>
  )
}
