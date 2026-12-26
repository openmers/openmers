import { Alert } from "@openmers/shop-ui"

/** `loaded` is what the function named under `load` in app.json answered. */
export default function Note({ loaded }: { loaded: string }) {
  return loaded ? <Alert role="status">{loaded}</Alert> : null
}
