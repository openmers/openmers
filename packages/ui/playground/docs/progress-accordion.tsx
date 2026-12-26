import {
  ProgressAccordion,
  ProgressAccordionContent,
  ProgressAccordionHeader,
  ProgressAccordionItem,
} from "@openmers/ui"

export default function Example() {
  return (
    <ProgressAccordion type="single" collapsible defaultValue="address">
      <ProgressAccordionItem value="address">
        <ProgressAccordionHeader status="completed">Address</ProgressAccordionHeader>
        <ProgressAccordionContent>12 Mill Road, Cambridge</ProgressAccordionContent>
      </ProgressAccordionItem>
      <ProgressAccordionItem value="payment">
        <ProgressAccordionHeader status="in-progress">Payment</ProgressAccordionHeader>
        <ProgressAccordionContent>Card</ProgressAccordionContent>
      </ProgressAccordionItem>
    </ProgressAccordion>
  )
}
