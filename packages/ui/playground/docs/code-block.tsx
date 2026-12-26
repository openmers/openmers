import { CodeBlock } from "@openmers/ui"

export default function Example() {
  return (
    <CodeBlock
      snippets={[
        {
          label: "app.json",
          language: "json",
          code: '{\n  "name": "Packing list",\n  "version": "1.0.0"\n}',
        },
      ]}
    />
  )
}
