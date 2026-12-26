import { RadioGroup, RadioGroupChoiceBox } from "@openmers/ui"

export default function Example() {
  return (
    <RadioGroup defaultValue="pickup" aria-label="Delivery">
      <RadioGroupChoiceBox value="ship" label="Ship it" description="Arrives in 2 to 3 days" />
      <RadioGroupChoiceBox value="pickup" label="Pick up" description="Ready today" />
    </RadioGroup>
  )
}
