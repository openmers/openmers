# Notes for coding agents

This folder is a small app for an Openmers shop. Read `.claude/skills/openmers-apps/SKILL.md` before you change
anything: it has the files, the events and every call of the shop. Read the others when you touch what they are about.

| Skill in `.claude/skills/`           | Read it before you                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `openmers-apps`                      | write or change anything                                                      |
| `react-you-might-not-need-an-effect` | write `useEffect`                                                             |
| `composition-patterns`               | split a page into components or add a yes/no prop                             |
| `react-best-practices`               | write or review a page; its parts about Next.js and servers do not apply here |
| `nanostore`                          | share state between components that are far apart                             |

Where a skill and `openmers-apps` differ, `openmers-apps` is right: pages have no network, no storage and no packages
but the ones it lists.

Work is done when both of these pass, run in the folder of the shop:

```bash
pnpm app check <this folder>
pnpm app test <this folder>
```
