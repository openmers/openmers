import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, expect, it } from "vitest"
import { problemsOf, readAppFolder } from "./folder"
import { newApp } from "./newApp"
import { installSkills } from "./skills"

const parent = mkdtempSync(join(tmpdir(), "openmers-app-"))
const folder = join(parent, "gift-note")
afterEach(() => rmSync(parent, { recursive: true }))

const SKILLS = [
  "openmers-apps",
  "react-you-might-not-need-an-effect",
  "composition-patterns",
  "react-best-practices",
  "nanostore",
]

it("starts an app with the skills beside it, none of which is part of the app", () => {
  newApp(folder)
  const files = readAppFolder(folder)
  expect(problemsOf(files)).toEqual([])
  expect(Object.keys(files).filter((name) => /claude|agents/i.test(name))).toEqual([])
  const notes = readFileSync(join(folder, "AGENTS.md"), "utf8")
  for (const name of SKILLS) {
    const skill = readFileSync(join(folder, ".claude/skills", name, "SKILL.md"), "utf8")
    expect(skill).toMatch(new RegExp(`^---\\nname: ${name}\\n`))
    expect(notes).toContain(`\`${name}\``)
  }

  // later, in an app with notes of its own
  writeFileSync(join(folder, "AGENTS.md"), "mine")
  writeFileSync(join(folder, ".claude/skills/nanostore/SKILL.md"), "old")
  rmSync(join(folder, "CLAUDE.md"))
  installSkills(folder)
  expect(readFileSync(join(folder, "AGENTS.md"), "utf8")).toBe("mine")
  expect(readFileSync(join(folder, ".claude/skills/nanostore/SKILL.md"), "utf8")).not.toBe("old")
  expect(existsSync(join(folder, "CLAUDE.md"))).toBe(true)
})
