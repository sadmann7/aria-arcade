import Link from "next/link";

import { buttonVariants } from "@/components/computer/ui/button";
import { chapters } from "@/lib/computer/chapters";

import { SiteHeader } from "./site-header";

const nand = [
  { a: 0, b: 0, out: 1 },
  { a: 0, b: 1, out: 1 },
  { a: 1, b: 0, out: 1 },
  { a: 1, b: 1, out: 0 },
];

export function ComputerHome() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div className="mx-auto grid w-full max-w-3xl gap-12 px-4 py-12 sm:py-16">
        <section className="grid gap-5">
          <p className="font-mono text-xs tracking-[0.08em] text-signal uppercase">
            One gate, all the way up
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            A computer built from NAND gates, from a 4-bit adder to Doom.
          </h1>
          <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">
            Every circuit here is made of one kind of gate. Each chapter builds
            on the last, and every one is live: flip the switches, step time
            forward one gate at a time, and open any chip to see the gates
            inside.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/computer/adder"
              className={buttonVariants({
                variant: "primary",
                className:
                  "min-h-10 cursor-pointer rounded-lg px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              })}
            >
              Start with the adder
            </Link>
            <Link
              href="/computer/doom"
              className={buttonVariants({
                variant: "outline",
                className:
                  "min-h-10 cursor-pointer rounded-lg px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              })}
            >
              Skip to Doom
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="nand"
          className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8"
        >
          <div className="grid gap-2">
            <h2 id="nand" className="text-base font-medium">
              The only gate
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              A NAND gate outputs 0 only when both of its inputs are 1. That is
              all it does. Adding, remembering and deciding all come from wiring
              NANDs to each other, and the chapters below show how.
            </p>
          </div>
          <table className="font-mono text-sm tabular-nums">
            <caption className="sr-only">What a NAND gate outputs</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="px-3 py-1 font-normal">A</th>
                <th className="px-3 py-1 font-normal">B</th>
                <th className="px-3 py-1 font-normal">Out</th>
              </tr>
            </thead>
            <tbody>
              {nand.map((row) => (
                <tr key={`${row.a}${row.b}`} className="text-center">
                  <td className="px-3 py-0.5">{row.a}</td>
                  <td className="px-3 py-0.5">{row.b}</td>
                  <td
                    className="px-3 py-0.5 data-on:text-signal"
                    data-on={row.out ? "" : undefined}
                  >
                    {row.out}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="chapters" className="grid gap-4">
          <h2 id="chapters" className="text-base font-medium">
            Five chapters
          </h2>
          <ol className="grid gap-2">
            {chapters.map((chapter, index) => (
              <li key={chapter.name}>
                <Link
                  href={chapter.href}
                  className="group grid grid-cols-[2rem_1fr] gap-x-3 gap-y-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="row-span-2 flex size-8 items-center justify-center rounded-full bg-muted font-mono text-sm tabular-nums group-hover:text-signal">
                    {index + 1}
                  </span>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-medium">{chapter.title}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {chapter.gates}
                    </span>
                  </span>
                  <span className="text-sm text-pretty text-muted-foreground">
                    {chapter.summary}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
