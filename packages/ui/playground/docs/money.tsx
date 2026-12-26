import { Money, Text } from "@openmers/ui"

export default function Example() {
  return (
    <Text>
      Total: <Money amount={129000} currency="EUR" />
    </Text>
  )
}
