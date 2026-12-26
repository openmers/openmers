import { Command, Copy } from "@openmers/ui"

export default function Example() {
  return (
    <Command>
      <code>pnpm app new packing-list</code>
      <Copy className="ms-auto" content="pnpm app new packing-list" />
    </Command>
  )
}
