import { ProgressTabs, ProgressTabsList, ProgressTabsTrigger } from "@openmers/ui"

export default function Example() {
  return (
    <ProgressTabs defaultValue="price">
      <ProgressTabsList>
        <ProgressTabsTrigger value="details" status="completed">
          Details
        </ProgressTabsTrigger>
        <ProgressTabsTrigger value="price" status="in-progress">
          Price
        </ProgressTabsTrigger>
        <ProgressTabsTrigger value="stock" status="not-started">
          Stock
        </ProgressTabsTrigger>
      </ProgressTabsList>
    </ProgressTabs>
  )
}
