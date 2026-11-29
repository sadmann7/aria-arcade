"use client";

import {
  Tree,
  TreeGroup,
  TreeItem,
  type TreeItemData,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import * as React from "react";

import { payloadToTree, type TraceSpan } from "@/lib/trace-workbench/traces";

function PayloadTreeNodes({ items }: { items: TreeItemData[] }) {
  return items.map((item) => (
    <TreeItem key={item.value} value={item.value} className="select-none">
      <TreeItemLabel className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 font-mono text-xs text-foreground hover:bg-white/6 data-selected:bg-primary/20 data-selected:text-foreground">
        {item.children ? (
          <TreeItemIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
            <span aria-hidden="true">▸</span>
          </TreeItemIndicator>
        ) : (
          <span
            aria-hidden="true"
            className="inline-block size-1.5 shrink-0 rounded-full bg-accent"
          />
        )}
        <span className="truncate">{item.label}</span>
      </TreeItemLabel>
      {item.children && (
        <TreeGroup className="ml-3 border-l border-divider pl-1.5">
          <PayloadTreeNodes items={item.children} />
        </TreeGroup>
      )}
    </TreeItem>
  ));
}

export function PayloadInspector({ span }: { span: TraceSpan | undefined }) {
  const [expanded, setExpanded] = React.useState<string[]>([
    "group:attributes",
    "group:headers",
    "group:events",
  ]);
  const [selected, setSelected] = React.useState<string | null>(
    "group:attributes",
  );

  const tree = span ? payloadToTree(span) : { items: [], details: {} };

  return (
    <>
      <div className="flex items-baseline justify-between gap-2 border-b border-divider pb-2">
        <div className="min-w-0">
          <h2 className="truncate font-ui text-sm font-semibold text-foreground">
            {span ? span.label : "Payload inspector"}
          </h2>
          {span && (
            <p className="font-mono text-[11px] text-muted-foreground">
              {span.service} · {span.protocol} · {span.duration}ms
            </p>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <Tree
          aria-label="Payload inspector"
          items={tree.items}
          expanded={expanded}
          onExpandedChange={setExpanded}
          value={selected}
          onValueChange={setSelected}
          className="flex flex-col gap-0.5"
        >
          <PayloadTreeNodes items={tree.items} />
        </Tree>
      </div>

      <div className="rounded-control border border-divider bg-background/70 px-2.5 py-2 font-mono text-[11px] text-secondary-foreground">
        {!span
          ? "No span matches the query."
          : selected
            ? (tree.details[selected] ?? selected)
            : "Select a payload entry to inspect its value."}
      </div>
    </>
  );
}
