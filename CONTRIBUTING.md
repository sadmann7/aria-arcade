# Contributing Guide

Thank you for investing your time in contributing to UI Arcade.

If you have any questions, feel free to reach out to [@sadmann17](https://x.com/sadmann17).

## Project Structure

- `src/app`: the gallery at `/` and one route per experiment.
- `src/components`: React UI. The shared shell sits at the top, and `src/components/<slug>` holds an experiment's components.
- `src/hooks/<slug>`: an experiment's hooks.
- `src/lib/<slug>`: an experiment's logic, data and workers. Experiments never import from each other's folders.
- `src/lib/experiments.ts`: the list the gallery shows.
- `src/styles`: global styles.
- `lint`: the repo's oxlint rules.

Code under a license other than MIT stays in one folder inside its experiment's `src/lib/<slug>`, with its own `LICENSE` file. `AGENTS.md` has the full conventions.

## Getting started

### Clone the project

```shell
git clone https://github.com/sadmann7/ui-arcade
cd ui-arcade
```

### Create a new branch

```shell
git checkout -b sadman/menu-tetris
```

### Install dependencies

```shell
pnpm install
```

### Start the dev server

```shell
pnpm dev
```

### Check your changes

```shell
pnpm check
pnpm test
pnpm build
```

### Commit your changes

When committing your changes, use the following format:

```text
<type>(<scope>): <description>
```

**Types:**

- `feat` : a new feature
- `fix` : a bug fix
- `refactor` : code change that is neither a feature nor a bug fix
- `perf` : performance improvement
- `style` : formatting, missing semicolons, etc. (no logic change)
- `test` : adding or updating tests
- `docs` : documentation changes only
- `chore` : build process, dependency updates, tooling
- `ci` : continuous integration changes

**Scope:**
Scope your commit to the part of the codebase that is affected, usually the experiment's slug, such as `menu-tetris`, or an area like `gallery`, `lint`, `ci` or `deps`.

Examples:

```shell
git commit -m "feat(menu-tetris): clear a row when every item in it is checked"
git commit -m "fix(gallery): keep focus on the list after going back"
```

### Create a pull request

When you're finished pushing your changes, open a pull request. Its title uses the same format, since pull requests are squash-merged.
