# Review

UI Arcade is a set of standalone experiments, so a mistake rarely breaks more than one route. The costly ones leak across that line: an experiment that breaks another one or the gallery, GPL code that escapes its folder into the MIT app, or an experiment that only works with a mouse when UI SDK gives it the keyboard for free.

## Checks

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`.
- `pnpm build` when a route, `next.config.ts` or the root layout changes.

## What to look for

- **Experiment boundaries.** An experiment imports only from its own `<slug>` folders in `src/components`, `src/hooks` and `src/lib`, UI SDK, React and Next.js. An import from another experiment's folders, or a new shared module outside the root layout, the shell in `src/components` and `globals.css`, is a finding.
- **License boundaries.** GPL or other non-MIT code and data stay in their own folder inside `src/lib/<slug>`, such as `src/lib/doom-grid/engine`, and in `public/<slug>`, with a `LICENSE` file beside them. Doom data must be Freedoom, never an id Software IWAD.
- **Keyboard and screen reader play.** The mechanics are ARIA behaviors, so every move must work from the keyboard and announce what changed. A mouse-only path, a lost focus or a role used against its pattern is a bug, even when the toy is meant to misbehave on purpose.
- **Escape hatches.** Toys that trap focus, move popups or fight the user must still let the user leave: Escape, a reachable link back to the gallery, and no trap that survives navigating away.
- **Gallery and routes agree.** Each entry in `src/lib/experiments.ts` has a route at `src/app/<slug>`, and each route has an entry.
- **Cleanup.** Timers, animation frames, workers and listeners an experiment starts stop when its route unmounts.

### Computer

The board draws whatever the simulation says, so a mistake usually means a circuit that settles to the wrong value, never settles, or shows lamps and wires that disagree with the readout, while the editor still looks fine.

- **Tick semantics.** Every gate in `step` reads the previous tick's signals, never ones written earlier in the same tick.
- **Prebuilt circuits.** A circuit in `src/lib/computer/builds` needs a test that checks every input it can take, and a gate count, so a rewire that still type-checks can't break it.
- **Two histories.** Back and Step move through signal history; Undo and Redo move through edits. An edit must not land in the signal history, and stepping back must not undo an edit.
- **Narrowed parts.** The gate, port and wire slots use `selects`, so a tick reaches only the parts whose signal changed. A slot that reads a state key a new way must list it in its `selects`, or its parts go stale.
- **Live drag state.** Panning, dragging gates and drawing wires update through `live` slots without rendering React, and a drag records one undo step on drop.
- **Wires into inputs.** An input takes one wire. Wiring into a taken input replaces its wire, and wiring the same pair again removes it.

## Skip

- `pnpm-lock.yaml`, files under `public/` and anything the formatter or lint already enforces.

## Format

- Start with a count: `N important, N nit, N pre-existing`. Say plainly when nothing needs fixing.
- Every finding gives `file:line` and the input or state that breaks.
- At most three nits.
