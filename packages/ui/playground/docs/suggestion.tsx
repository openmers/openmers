import { Suggestion, SuggestionGroup } from "@openmers/ui"

export default function Example() {
  return (
    <SuggestionGroup>
      <Suggestion onDismiss={() => {}}>
        <a href="#stock">4 products are almost sold out</a>
      </Suggestion>
    </SuggestionGroup>
  )
}
