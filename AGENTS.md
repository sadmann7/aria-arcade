# Agents

## Comments

Default to no comment. Write one only for a constraint, an external quirk, or an invariant the code can't show, in one line where you can and four at most. Don't restate names, narrate steps, record history, or explain the fix you just made; the PR carries that.

- Full sentences ending with a full stop, including notes after code on the same line.
- No required verb form, and no "we" or "our".
- JSDoc only on the public API (props, options, hooks and functions users import): one sentence, no types, no empty `@param` or `@returns`. Components and parts get none, and neither do internal helpers, even ones another file imports.
- A `TODO:` links the issue that tracks it. No bare `#123`.
- No section dividers, commented-out code, or test step labels.

`ui-arcade/comment-style` in `lint/comment-style.ts` enforces the mechanical parts.

## Skills

`.agents/skills` holds the skills for this repo, and `.claude/skills` links to it. Read a skill's `SKILL.md` and follow it before the work it covers.

- `ui-sdk`: any UI built on UI SDK. It links to the copy that ships in `@ui-sdk/core`, so it matches the installed version. Its docs are in `node_modules/@ui-sdk/react/docs`; start from `llms.txt`.

## Project

UI Arcade is a playground of experiments built with Next.js, Tailwind CSS and UI SDK: deep browser tools, such as a trace waterfall inspector or a beatmaker, agent-native demos built on `createAgent` and WebMCP, and toys, such as the games already here.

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

## Computer

Computer, at `/computer`, is a logic simulator where every gate is a UI SDK part and every circuit is built only from switches, NAND gates and lamps. `/computer` introduces it, and five chapters sit under it: `adder`, `register` for the clock and register, `cpu`, `core` for the RV32I core on the board and `doom` for programs on the core with a screen. `src/lib/computer/chapters.ts` has the chapters in order, with what each board suggests trying, and `src/components/computer/chapter-guide.tsx` shows that beside each board.

- `src/components/computer/editor`: the editor. `circuit-editor.ts` is the primitive: the viewport, moving gates, wiring, roving focus, the clock, tick history and edit undo. `editor-screen.tsx` renders it, and `builds.ts` gives each circuit its layout, readout and settle message. The editor keeps the top-level circuit (`top`) and the chip library (`chips`) as the truth and shows the level the `path` of open chips points at. Every edit writes that level back through `commit`, so editing inside a chip changes every copy of it. Parts read signals through `shown`, which maps each part on the open level to the flat gate that drives it.
- `src/lib/computer/circuit`: the circuit with no React. `simulate.ts` steps a circuit one gate delay per tick, `engine.ts` compiles one into a function that ticks exactly like `step` but much faster, `cycles.ts` runs circuits built from flip-flop chips once per clock cycle, `chips.ts` flattens chips into their gates, named by path like `alu0/adder/n5`, and `buses.ts` draws numbered pins as one bus; only the drawing changes.
- `src/lib/computer/builds`: circuits built from NAND gates with `builder.ts`. `builds/riscv` is the RV32I core built from chips; `machine.ts` runs it against memory and the devices, `handoff.ts` moves a running program between it and the emulator, and `computer.worker.ts` and `check.worker.ts` run it off the main thread.
- `src/lib/computer/riscv`: the RV32I reference the gate core is checked against: the ISA, an assembler, the emulator, the devices at `0xf0000000`, `fast.ts`, which compiles basic blocks to JavaScript for Doom, and Doom's memory layout.
- `src/lib/computer/programs`: C and assembly for the core, built by `pnpm computer:programs` (needs clang and lld 21) into `bin`, which is checked in so tests don't need the compiler. `riscv-tests` holds the vendored official tests under their own license. `doom` is the GPL folder: doomgeneric, its patch, the platform layer and the built `doom/bin/doom.bin`. `src/app/computer/programs/[name]` serves the binaries to the page. `public/computer/doom` holds Freedoom's WAD gzipped, which `pnpm computer:wad` downloads and checks again.
- `src/lib/computer/docs/roadmap.md` has the end goal, Doom on a CPU built from NAND gates, and its milestones; mark one done when it lands. `docs/findings.md` collects what measurements and dead ends taught: add to it when something would save the next person time.
- `builds/riscv/gates-frame.test.ts` draws a whole Doom frame on the gates, which takes minutes, so it runs only with `GATES_FRAME` set to the frame to hand over after.
- `cn` in `src/lib/computer/cn.ts` also takes a class name that's a function of a part's state, so pass a part's `className` through it without narrowing it to a string.

Every NAND reads its inputs from the previous tick, so a signal moves through one gate per tick. A circuit has settled when a tick changes nothing. A clock never settles. Latches start from `powerOn`, which holds them cleared while the rest settles, because a cross-coupled pair that starts with both outputs low oscillates.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
