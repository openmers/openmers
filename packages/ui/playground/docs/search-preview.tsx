import { SearchPreview } from "@openmers/ui"

export default function Example() {
  return (
    <SearchPreview
      siteName="Hill Roasters"
      url="https://shop.example.com/products/stoneware-mug"
      title="Stoneware mug, 350 ml"
      description="Thrown by hand, holds 350 ml and goes in the dishwasher."
      emptyText="Add a title to see how this may look in search results."
    />
  )
}
