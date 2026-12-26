import { ToggleGroup, ToggleGroupItem } from "@openmers/shop-ui"

export default function Example() {
  return (
    <ToggleGroup type="single" defaultValue="m" variant="outline" aria-label="Size">
      <ToggleGroupItem value="s">S</ToggleGroupItem>
      <ToggleGroupItem value="m">M</ToggleGroupItem>
      <ToggleGroupItem value="l">L</ToggleGroupItem>
    </ToggleGroup>
  )
}
