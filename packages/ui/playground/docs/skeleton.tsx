import { SkeletonCard, SkeletonPage } from "@openmers/ui"

export default function Example() {
  return (
    <div className="flex w-full max-w-lg flex-col gap-8">
      <SkeletonPage />
      <SkeletonCard className="h-24" />
    </div>
  )
}
