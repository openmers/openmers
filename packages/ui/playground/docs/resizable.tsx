import { ResizableSplit, Text } from "@openmers/ui"

export default function Example() {
  return (
    <ResizableSplit
      className="h-32 rounded-lg border"
      start={<Text className="p-4">List</Text>}
      end={<Text className="p-4">Preview</Text>}
    />
  )
}
