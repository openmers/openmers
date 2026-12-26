import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  FocusModalTrigger,
  Input,
} from "@openmers/ui"

export default function Example() {
  return (
    <FocusModal defaultOpen>
      <FocusModalTrigger asChild>
        <Button>New service</Button>
      </FocusModalTrigger>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>New service</FocusModalTitle>
          <FocusModalDescription>Customers can book it at once.</FocusModalDescription>
        </FocusModalHeader>
        <FocusModalBody>
          <Input aria-label="Name" placeholder="Name" />
        </FocusModalBody>
        <FocusModalFooter>
          <Button>Create</Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
