import {
  PropertyRow,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex w-72 flex-col gap-0.5">
      <PropertyRow label="Status" htmlFor="state">
        <Select defaultValue="active">
          <QuietSelectTrigger id="state">
            <SelectValue />
          </QuietSelectTrigger>
          <SelectContent align="end">
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
          </SelectContent>
        </Select>
      </PropertyRow>
      <PropertyRow label="Orders">12</PropertyRow>
      <PropertyRow label="Joined">14 Dec 2026</PropertyRow>
    </div>
  )
}
