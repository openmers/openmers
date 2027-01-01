import {
  ConditionRow,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"

export default function Example() {
  return (
    <ConditionRow label="Price" removeLabel="Remove condition" onRemove={() => {}}>
      <span className="px-2 font-medium">Price</span>
      <Select defaultValue="less">
        <SelectTrigger aria-label="Comparison" className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="less">is less than</SelectItem>
          <SelectItem value="more">is more than</SelectItem>
        </SelectContent>
      </Select>
      <div className="min-w-32 flex-1">
        <Input aria-label="Amount" inputMode="decimal" defaultValue="50" />
      </div>
    </ConditionRow>
  )
}
