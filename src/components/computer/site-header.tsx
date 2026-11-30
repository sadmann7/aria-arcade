import Link from "next/link";
import * as React from "react";

import { type ChapterName, chapterOf, chapters } from "@/lib/computer/chapters";

interface SiteHeaderProps {
  current?: ChapterName;
  description?: string;
}

export function SiteHeader({ current, description }: SiteHeaderProps) {
  const title = current ? chapterOf(current).chapter?.title : undefined;
  return (
    <header className="border-b border-border">
      {title ? <h1 className="sr-only">{title}</h1> : null}
      <div className="flex items-center gap-x-3 px-4 py-2.5">
        <Link
          href="/"
          aria-label="All experiments"
          className="silk-glass grid size-8 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
            <path
              d="M15 6l-6 6 6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </Link>
        <Link
          href="/computer"
          className="shrink-0 rounded-md text-base font-semibold focus-visible:outline-2 focus-visible:outline-ring"
        >
          Computer
        </Link>
        <nav
          aria-label="Chapters"
          className="-my-1 flex min-w-0 [scrollbar-width:none] gap-1 overflow-x-auto py-1 text-sm"
        >
          {chapters.map((chapter, index) => (
            <Link
              key={chapter.name}
              href={chapter.href}
              aria-current={chapter.name === current ? "page" : undefined}
              className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
            >
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              {chapter.title}
            </Link>
          ))}
        </nav>
      </div>
      {description ? (
        <p className="px-4 pb-2.5 text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
    </header>
  );
}
