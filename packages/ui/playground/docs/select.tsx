import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"

export default function Example() {
  return (
    <Select defaultValue="de">
      <SelectTrigger aria-label="Country">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="de">Germany</SelectItem>
        <SelectItem value="tr">Türkiye</SelectItem>
      </SelectContent>
    </Select>
  )
}
