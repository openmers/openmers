import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dirname, "../../../..")

/** Puts the skills for coding agents into the folder of an app, or brings them up to date; its own notes stay. */
export function installSkills(folder: string): void {
  const skills = join(folder, ".claude/skills")
  cpSync(join(root, "templates/skills"), skills, { recursive: true })
  mkdirSync(join(skills, "openmers-apps"), { recursive: true })
  copyFileSync(join(root, "apps/docs/public/skills.md"), join(skills, "openmers-apps/SKILL.md"))
  for (const name of ["AGENTS.md", "CLAUDE.md"]) {
    const note = join(folder, name)
    if (!existsSync(note)) copyFileSync(join(root, "templates/app", name), note)
  }
}
