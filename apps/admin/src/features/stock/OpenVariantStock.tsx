import { Button, Container, Input } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { m } from "../../paraglide/messages.js"

/** Goes to the stock page of the variant whose id is typed in. */
export function OpenVariantStock() {
  const navigate = useNavigate()
  const [variantId, setVariantId] = useState("")

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const variantPublicId = variantId.trim()
    if (variantPublicId === "") return
    void navigate({ to: "/settings/stock/$variantPublicId", params: { variantPublicId } })
  }

  return (
    <Container>
      <form className="flex items-center gap-2" onSubmit={submit}>
        <Input
          aria-label={m.variant_id()}
          placeholder={m.variant_id()}
          value={variantId}
          onChange={(event) => setVariantId(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          {m.open_variant_stock()}
        </Button>
      </form>
    </Container>
  )
}
