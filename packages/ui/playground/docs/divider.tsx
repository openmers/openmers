import { Divider, Text } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-3">
      <Text>Subtotal</Text>
      <Divider />
      <Text weight="plus">Total</Text>
    </div>
  )
}
