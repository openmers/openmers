import {
  Button,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  PromptTrigger,
} from "@openmers/ui"

export default function Example() {
  return (
    <Prompt defaultOpen>
      <PromptTrigger asChild>
        <Button variant="danger">Delete</Button>
      </PromptTrigger>
      <PromptContent>
        <PromptHeader>
          <PromptTitle>Delete this service?</PromptTitle>
          <PromptDescription>Its bookings stay. This cannot be undone.</PromptDescription>
        </PromptHeader>
        <PromptFooter>
          <PromptCancel>Cancel</PromptCancel>
          <PromptAction>Delete</PromptAction>
        </PromptFooter>
      </PromptContent>
    </Prompt>
  )
}
