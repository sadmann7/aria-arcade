import Link from "next/link";
import * as React from "react";

import { type ChapterName, chapterOf, chapters } from "@/lib/chapters";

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
