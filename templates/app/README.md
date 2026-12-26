# Delivery note

A small app for an [Openmers](https://openmers.com) shop: a sentence about delivery on every product page and in the
cart. Change it into your own app.

| Folder        | What belongs there                                       |
| ------------- | -------------------------------------------------------- |
| `app.json`    | Name, permissions, and which file does what              |
| `functions/`  | Code that runs on the server, one file for each function |
| `admin/`      | The page for the staff                                   |
| `storefront/` | What visitors of the shop see                            |
| `lib/`        | Code that several of them share                          |
| `tests/`      | Tests; they are not part of the app                      |
| `.claude/`    | Skills for coding agents; `AGENTS.md` lists them         |

Run these in the folder of your shop:

```bash
pnpm app dev my-apps/delivery-note    # every saved change goes live in the shop on this computer
pnpm app test my-apps/delivery-note   # runs tests/ against a shop in memory
pnpm app check my-apps/delivery-note  # says what the shop would refuse
pnpm app skills my-apps/delivery-note # brings the skills for coding agents up to date
```

Everything an app can do: https://docs.openmers.com/develop/apps
