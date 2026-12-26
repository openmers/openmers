import { Skeleton } from "@openmers/shop-ui"

export default function Example() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-5 w-32" />
    </div>
  )
}
