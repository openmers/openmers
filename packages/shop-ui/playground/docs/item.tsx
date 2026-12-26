import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@openmers/shop-ui"

export default function Example() {
  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>Tuesday, 14:00</ItemTitle>
        <ItemDescription>Cup painting, 90 minutes</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm">Book</Button>
      </ItemActions>
    </Item>
  )
}
