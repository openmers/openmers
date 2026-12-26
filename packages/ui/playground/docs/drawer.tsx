import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  Textarea,
} from "@openmers/ui"

export default function Example() {
  return (
    <Drawer defaultOpen>
      <DrawerTrigger asChild>
        <Button variant="secondary">Edit note</Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Order 2027-000042</DrawerTitle>
          <DrawerDescription>Only staff see this note.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <Textarea aria-label="Note" defaultValue="Ring the bell twice." />
        </DrawerBody>
        <DrawerFooter>
          <Button>Save</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
