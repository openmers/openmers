import { Alert } from "@openmers/ui"

/** `loaded` is what the function named under `load` in app.json answered. */
export default function Note({ loaded }: { loaded: string }) {
  return loaded ? <Alert variant="info">{loaded}</Alert> : null
}
