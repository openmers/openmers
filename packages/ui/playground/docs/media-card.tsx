import {
  Button,
  MediaCard,
  MediaCardActions,
  MediaCardContent,
  MediaCardDescription,
  MediaCardMedia,
  MediaCardTitle,
} from "@openmers/ui"

export default function Example() {
  return (
    <MediaCard className="w-64">
      <MediaCardMedia className="bg-linear-to-br from-green-200 to-sky-200" />
      <MediaCardContent>
        <MediaCardTitle>Spring theme</MediaCardTitle>
        <MediaCardDescription>Fresh colors for the start page.</MediaCardDescription>
      </MediaCardContent>
      <MediaCardActions>
        <Button size="small">Use it</Button>
      </MediaCardActions>
    </MediaCard>
  )
}
