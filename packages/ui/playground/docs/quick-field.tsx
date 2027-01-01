import { Input, QuickField, SelectChip, SelectItem, SwitchChip } from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [barcode, setBarcode] = useState("4006381333931")
  return (
    <div className="flex flex-wrap gap-2">
      <QuickField label="Barcode" value={barcode}>
        <Input
          aria-label="Barcode"
          value={barcode}
          onChange={(event) => setBarcode(event.target.value)}
        />
      </QuickField>
      <QuickField label="Cost per item">
        <Input aria-label="Cost per item" inputMode="decimal" />
      </QuickField>
      <SelectChip label="Tax" value="standard" onValueChange={() => {}}>
        <SelectItem value="standard">Standard</SelectItem>
        <SelectItem value="reduced">Reduced</SelectItem>
      </SelectChip>
      <SwitchChip defaultChecked>Sell when out of stock</SwitchChip>
    </div>
  )
}
