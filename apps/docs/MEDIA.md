# Pictures of the docs

Every page about the store and its settings shows how a task is done: a moving picture of the whole task and
screenshots of its steps. They are made by a script, never by hand, so they can be made again at any time.

## The rule

When something people can see in the admin changes, the pictures are made again in the same commit:

```bash
pnpm docs:media                 # every task, in English and Turkish
pnpm docs:media product order   # only these
pnpm docs:media --list          # the names of the tasks
pnpm docs:media --all           # write every file, even where nothing changed
```

1. Run it. `changed` means the screens are different and the files were written, `same` that they were kept.
2. If a task fails, a button or field it uses is gone or has moved. Correct its scene.
3. Look at the new pictures, and correct the steps on the page if the task is done differently now.
4. Commit the pictures with the change, and publish the docs.

`pnpm check:docs` fails when a page shows a picture that does not exist, or a picture is on no page. It cannot
see that a picture is old: that is what the rule is for.

## A new screen

Every screen of the admin has a page in the docs. `scripts/docs-screens.ts` says which one, and `pnpm check:docs`
fails when a screen is not in it. Write the page in English and Turkish: what the screen is for, the steps with a
picture, what each field means, and what people get wrong.

## A new task

1. Add a scene to `integration-tests/docs-media/scenes`. Name buttons by their text key in
   `apps/admin/messages`, so that a new wording is followed: `cam.click(button("new_product"))`.
2. `cam.still(what)` keeps a screenshot with a frame around `what`.
3. Run `pnpm docs:media <id> --look`. When it fails, the last screen is in the temporary folder as
   `docs-media-<language>-<id>.png`.
4. Show it on the English and on the Turkish page: `<id>.webp` moves, `<id>-1.webp` and so on are the steps.

## How it works

The script opens its own shop on this computer with example data (`demo.ts`), on a fixed day, and gives every task
a fresh copy of it. No real shop is touched. `media/scenes.json` keeps a key of each task's screens: words, places,
icons, and the colors of `packages/tokens`. It needs `ffmpeg` and Chromium
(`pnpm exec playwright-core install chromium`).

## The look

`apps/docs/theme.css` gives the site the look of the admin. Colors, corners and shadows come from
`packages/tokens`: `pnpm --filter @openmers/tokens build:theme` writes them.

## Pictures of components

`pnpm docs:components [name…]` takes one picture of each example in `packages/ui/playground/docs` and `packages/shop-ui/playground/docs` and puts it into `apps/docs/public/components`. Run it when a component or its example changes. A new component needs an example there and a line in `scripts/docs-ui-texts.ts`; `pnpm check:docs` names what is missing. `pnpm docs:reference` then writes the page.
