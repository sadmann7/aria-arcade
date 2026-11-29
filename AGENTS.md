# Agents

## Comments

Default to no comment. Write one only for a constraint, an external quirk, or an invariant the code can't show, in one line where you can and four at most. Don't restate names, narrate steps, record history, or explain the fix you just made; the PR carries that.

- Full sentences ending with a full stop, including notes after code on the same line.
- No required verb form, and no "we" or "our".
- JSDoc only on the public API (props, options, hooks and functions users import): one sentence, no types, no empty `@param` or `@returns`. Components and parts get none, and neither do internal helpers, even ones another file imports.
- A `TODO:` links the issue that tracks it. No bare `#123`.
- No section dividers, commented-out code, or test step labels.

`ui-combo/comment-style` in `lint/comment-style.ts` enforces the mechanical parts.

## Skills

`.agents/skills` holds the skills for this repo, and `.claude/skills` links to it. Read a skill's `SKILL.md` and follow it before the work it covers.

- `ui-sdk`: any UI built on UI SDK. It links to the copy that ships in `@ui-sdk/core`, so it matches the installed version. Its docs are in `node_modules/@ui-sdk/react/docs`; start from `llms.txt`.

## Project

UI Combo is a playground of experiments built with Next.js, Tailwind CSS and UI SDK: deep browser tools, such as a trace waterfall inspector or a beatmaker, agent-native demos built on `createAgent` and WebMCP, and toys, such as the games already here.

- `src/app`: the gallery at `/`, one thin route per experiment and their metadata images.
- `src/styles/globals.css`: the color tokens, which use shadcn/ui role names.
- `src/components`: React UI, including UI SDK primitives built with `definePrimitive` or `createParts`. The shared shell (the brand mark, the gallery's launcher and the error and not-found fallback) sits at the top, and each experiment's components are in `src/components/<slug>`.
- `src/hooks/<slug>`: an experiment's hooks, as `use-<name>.ts`.
- `src/lib`: everything that isn't UI. `experiments.ts` is the list the gallery shows, and each experiment's logic, data, workers, agents and engine glue are in `src/lib/<slug>`.

## Experiments

Each experiment is one route and a folder named after its slug in each of `src/components`, `src/hooks` and `src/lib`, and stands alone.

- Its slug is kebab-case, such as `menu-tetris`. Its React UI lives in `src/components/<slug>`, its hooks in `src/hooks/<slug>`, and its logic, data and workers in `src/lib/<slug>`. Leave out a folder it has nothing for.
- Tests sit next to the file they test, as `<name>.test.ts` or `<name>.test.tsx`.
- Its route is `src/app/<slug>/page.tsx`, which only renders the experiment's entry from `src/components/<slug>` and sets its metadata.
- Add it to `experiments` in `src/lib/experiments.ts` so the gallery lists it.
- An experiment imports only from its own `<slug>` folders, UI SDK, React and Next.js. Experiments never import from each other; copy what you need instead of making a shared module. The root layout, the shell in `src/components` and `globals.css` are the only shared UI.
- Import from the same folder with `./`, and from any other folder through `@/`.
- Files it serves as static assets go in `public/<slug>`.

## Licenses

The repo is MIT. Code or data under any other license, such as a GPL engine, stays in one folder of its own inside the experiment's `src/lib/<slug>`, such as `src/lib/doom-grid/engine`, and in its `public/<slug>` folder, with its own `LICENSE` file there. Nothing outside that folder imports it except the experiment's own glue. The Doom experiment uses Freedoom data only, never id Software's IWADs.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
