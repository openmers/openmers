import { DirectionProvider, Label, Switch } from "@openmers/shop-ui"

export default function Example() {
  return (
    <DirectionProvider dir="rtl">
      <div dir="rtl" className="flex items-center gap-2">
        <Switch id="news" defaultChecked />
        <Label htmlFor="news">أخبار المتجر</Label>
      </div>
    </DirectionProvider>
  )
}
