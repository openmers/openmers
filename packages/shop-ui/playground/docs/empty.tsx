import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@openmers/shop-ui"

export default function Example() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No bookings yet</EmptyTitle>
        <EmptyDescription>Choose a day to see free times.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button>Choose a day</Button>
      </EmptyContent>
    </Empty>
  )
}
