import Link from "next/link";
import * as React from "react";

import type { BuildName } from "@/components/editor/builds";

type Page = BuildName | "riscv";

const links: { build: Page; href: string; label: string }[] = [
  { build: "adder", href: "/", label: "Adder" },
  { build: "register", href: "/register", label: "Clock and register" },
  { build: "cpu", href: "/cpu", label: "CPU" },
  { build: "core", href: "/core", label: "RISC-V core" },
  { build: "riscv", href: "/riscv", label: "RISC-V" },
];

interface SiteHeaderProps {
  current: Page;
  description: string;
}

export function SiteHeader({ current, description }: SiteHeaderProps) {
  return (
    <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border px-4 py-3">
      <h1 className="text-base font-semibold">Computer</h1>
      <nav aria-label="Circuits" className="flex gap-1 text-sm">
        {links.map((link) => (
          <Link
            key={link.build}
            href={link.href}
            aria-current={link.build === current ? "page" : undefined}
            className="rounded-md px-2 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  );
}
