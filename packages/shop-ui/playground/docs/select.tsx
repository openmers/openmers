import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Select defaultValue="blue">
      <SelectTrigger aria-label="Color">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="blue">Blue</SelectItem>
        <SelectItem value="red">Red</SelectItem>
      </SelectContent>
    </Select>
  )
}
