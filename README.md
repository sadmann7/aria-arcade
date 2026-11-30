# UI Arcade

![UI Arcade](.github/logo.png)

Interfaces you can play with: deep browser tools, agent-native demos and toys.

Play it at [ui-arcade.com](https://ui-arcade.com).

Each experiment is one route in a single Next.js app, with its own folders in `src/components`, `src/hooks` and `src/lib`.

```shell
pnpm install
pnpm dev
```

## Doom grid

Doom grid runs the [Woof](https://github.com/fabiangreffrath/woof) engine, built to WebAssembly, on [Freedoom](https://freedoom.github.io/). Neither is committed, so build them once before opening `/doom-grid`:

```shell
pnpm setup:engine
```

It needs [Emscripten](https://emscripten.org) on your `PATH` (CI uses 7.0.0), git, curl and unzip. It compiles a pinned Woof commit once per experiment, with the patches in its `src/lib/<slug>/engine` folder, downloads a checksummed Freedoom release, and writes both to `public/<slug>/engine`. Run it again after changing anything in an engine folder.

## Computer

Computer, at `/computer`, builds a computer from NAND gates, from a 4-bit adder to a RISC-V core that runs Doom. Its programs are compiled and checked in, so it needs no setup. To rebuild them after changing anything in `src/lib/computer/programs`, run `pnpm computer:programs`, which needs clang and lld 21 with the RISC-V target. `pnpm computer:wad` downloads and checks Freedoom's WAD again. `src/lib/computer/README.md` lists the editor's controls.

## License

MIT, except for code inside an experiment's folder that carries its own license file.
