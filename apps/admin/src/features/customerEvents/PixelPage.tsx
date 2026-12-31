import type { CustomerEvents, Pixel } from "@openmers/contract"
import { Button } from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { m } from "../../paraglide/messages.js"
import { PixelFields } from "./PixelFields"
import { newPixel, PIXEL_KINDS } from "./pixelKinds"
import { useSaveEvents } from "./useSaveEvents"

type Props = {
  events: CustomerEvents
  /** A saved pixel, else `kind` says which one to add. */
  saved?: Pixel
  kind?: Pixel["kind"]
  canWrite: boolean
}

export function PixelPage({ events, saved, kind = "custom", canWrite }: Props) {
  const navigate = useNavigate()
  const [start] = useState(() => saved ?? newPixel(kind))
  const [pixel, setPixel] = useState(start)
  const save = useSaveEvents()
  const others = (events.pixels ?? []).filter(({ id }) => id !== start.id)
  const store = (pixels: Pixel[]) =>
    save.mutate(
      { ...events, pixels },
      {
        onSuccess: () => void navigate({ to: "/settings/customer-events", ignoreBlocker: true }),
      },
    )

  return (
    <SettingsForm
      title={saved ? saved.name : m.add_3({ label: PIXEL_KINDS[kind] })}
      closeTo="/settings/customer-events"
      canSave={canWrite}
      dirty={JSON.stringify(pixel) !== JSON.stringify(start)}
      isPending={save.isPending}
      onSave={() =>
        store(
          saved
            ? (events.pixels ?? []).map((item) => (item.id === pixel.id ? pixel : item))
            : [...others, pixel],
        )
      }
      extra={
        saved ? (
          <Button type="button" variant="danger" onClick={() => store(others)}>
            <Trash2 aria-hidden />
            {m.remove_2()}
          </Button>
        ) : null
      }
    >
      <PixelFields pixel={pixel} onChange={setPixel} />
    </SettingsForm>
  )
}
