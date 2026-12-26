import { Field, FieldDescription, FieldLabel, Input } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Field>
      <FieldLabel htmlFor="engraving">Engraving</FieldLabel>
      <Input id="engraving" defaultValue="For Ada" />
      <FieldDescription>Up to 20 letters.</FieldDescription>
    </Field>
  )
}
