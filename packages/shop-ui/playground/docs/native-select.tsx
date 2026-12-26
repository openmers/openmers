import { NativeSelect, NativeSelectOption } from "@openmers/shop-ui"

export default function Example() {
  return (
    <NativeSelect aria-label="Size" defaultValue="m">
      <NativeSelectOption value="s">Small</NativeSelectOption>
      <NativeSelectOption value="m">Medium</NativeSelectOption>
    </NativeSelect>
  )
}
