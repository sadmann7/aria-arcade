"use client";

import type { AgentAction } from "@ui-sdk/react/agent";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  type createAlertDialogController,
} from "@ui-sdk/react/alert-dialog";

export interface FirewallPrompt {
  step: AgentAction;
  fuseTotalMs: number;
  fuseRemainingMs: number;
}

interface FirewallDialogProps {
  controller: ReturnType<typeof createAlertDialogController>;
  prompt: FirewallPrompt | null;
}

export function FirewallDialog({ controller, prompt }: FirewallDialogProps) {
  const fusePercent = prompt
    ? Math.max(
        0,
        Math.min(100, (prompt.fuseRemainingMs / prompt.fuseTotalMs) * 100),
      )
    : 0;
  const fuseSeconds = prompt
    ? (Math.max(0, prompt.fuseRemainingMs) / 1000).toFixed(1)
    : "0.0";

  return (
    <div data-agent-hidden="">
      <AlertDialog controller={controller}>
        <AlertDialogBackdrop className="fixed inset-0 bg-black/75 backdrop-blur-[2px] transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialogContent className="fixed top-1/2 left-1/2 w-[min(29rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-card border border-destructive/60 bg-card p-5 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.85),0_0_0_1px_rgba(224,88,78,0.2)] transition-[opacity,transform] duration-150 ease-out data-ending-style:scale-96 data-ending-style:opacity-0 data-starting-style:scale-96 data-starting-style:opacity-0 motion-reduce:transition-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-[2px] border border-destructive/50 bg-destructive/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-semibold tracking-[0.06em] whitespace-nowrap text-destructive uppercase">
              data-agent-confirm · allow() gate
            </span>
            <span className="font-mono text-xs leading-4 font-semibold text-destructive tabular-nums">
              AUTO-BREACH IN {fuseSeconds}s
            </span>
          </div>

          <AlertDialogTitle className="mt-3 font-display text-xl leading-6 tracking-[-0.02em] text-foreground">
            Firewall intercept
          </AlertDialogTitle>

          <AlertDialogDescription className="mt-1.5 font-ui text-sm leading-5 text-secondary-foreground">
            {prompt?.step.confirm ??
              "HELIO-9 requested a confirmed reactor action."}
          </AlertDialogDescription>

          {prompt ? (
            <div className="mt-3 rounded-control border border-border bg-background/80 px-3 py-2 font-mono text-xs leading-4 text-primary">
              act(&#123; ref: &quot;{prompt.step.label ?? prompt.step.ref}
              &quot;, action: &quot;{prompt.step.action}&quot;, args:{" "}
              {JSON.stringify(prompt.step.args)} &#125;)
            </div>
          ) : null}

          <div
            aria-hidden="true"
            className="mt-4 h-1.5 w-full overflow-hidden rounded-[2px] bg-muted"
          >
            <div
              className="h-full bg-destructive transition-[width] duration-75 ease-linear motion-reduce:transition-none"
              style={{ width: `${fusePercent}%` }}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
            <AlertDialogClose className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control bg-primary px-4 font-ui text-sm font-semibold text-primary-foreground transition-transform duration-150 ease-out hover:bg-primary/90 active:scale-[0.97]">
              Deny intrusion
            </AlertDialogClose>
            <AlertDialogClose
              value="confirm"
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control border border-destructive/50 bg-destructive/15 px-4 font-ui text-sm font-semibold text-destructive transition-transform duration-150 ease-out hover:bg-destructive/25 active:scale-[0.97]"
            >
              Allow breach
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
