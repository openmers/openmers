import { expect, it } from "vitest"
import { withChips, withoutChips } from "./variableChips"

const variables = [{ name: "email", label: "Contact <e-mail>" }]

it("shows known variables as blocks and stores them as they were", () => {
  const html = '<p>{{email}} {{ email }} {{other}} <a href="mailto:{{email}}">x</a></p>'
  const shown = withChips(html, variables)
  expect(shown.match(/mceNonEditable/g)).toHaveLength(2)
  expect(shown).toContain("Contact &lt;e-mail&gt;</span>")
  expect(shown).toContain('{{other}} <a href="mailto:{{email}}">')
  expect(withoutChips(shown)).toBe(html.replace("{{ email }}", "{{email}}"))
})
