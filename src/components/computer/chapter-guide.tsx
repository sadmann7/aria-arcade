"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import Link from "next/link";
import * as React from "react";

import { type ChapterName, chapterOf, chapters } from "@/lib/computer/chapters";
import { cn } from "@/lib/computer/cn";

const trigger =
  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring after:size-1.5 after:shrink-0 after:rotate-45 after:border-r after:border-b after:border-current after:text-muted-foreground after:transition-transform after:duration-150 data-open:after:-rotate-135";

interface ChapterGuideProps {
  name: ChapterName;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function ChapterGuide({
  name,
  defaultOpen = true,
  className,
  children,
}: ChapterGuideProps) {
  const { chapter, number, next } = chapterOf(name);
  if (!chapter) return null;
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className={cn("grid gap-2.5 px-3.5 py-3 text-xs/normal", className)}
    >
      <CollapsibleTrigger className={trigger}>
        <span className="grid gap-0.5">
          <span className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
            Chapter {number} of {chapters.length}
          </span>
          <span className="text-sm font-medium">{chapter.title}</span>
        </span>
      </CollapsibleTrigger>
      <CollapsiblePanel className="grid gap-2.5">
        <div className="grid gap-1.5">
          <h2 className="font-medium">Try this</h2>
          <ol className="grid list-decimal gap-1.5 pl-4 text-muted-foreground marker:text-muted-foreground">
            {chapter.tries.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </div>
        <Collapsible className="grid gap-1.5 border-t border-border pt-2.5">
          <CollapsibleTrigger className={trigger}>
            <span className="font-medium">Controls</span>
          </CollapsibleTrigger>
          <CollapsiblePanel className="text-muted-foreground">
            {children}
          </CollapsiblePanel>
        </Collapsible>
        {next ? (
          <Link
            href={next.href}
            className="flex items-center justify-between rounded-md border-t border-border pt-2.5 font-medium hover:text-signal focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>
              <span className="text-muted-foreground">Next: </span>
              {next.title}
            </span>
            <span aria-hidden>→</span>
          </Link>
        ) : (
          <Link
            href="/computer"
            className="flex items-center justify-between rounded-md border-t border-border pt-2.5 font-medium hover:text-signal focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Back to the start</span>
            <span aria-hidden>→</span>
          </Link>
        )}
      </CollapsiblePanel>
    </Collapsible>
  );
}
