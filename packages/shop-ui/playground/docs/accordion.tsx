import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Accordion type="single" collapsible defaultValue="care">
      <AccordionItem value="care">
        <AccordionTrigger>How do I wash it?</AccordionTrigger>
        <AccordionContent>In the dishwasher, up to 60 °C.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="size">
        <AccordionTrigger>How much fits in?</AccordionTrigger>
        <AccordionContent>300 ml.</AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
