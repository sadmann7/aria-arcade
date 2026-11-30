import type { ChangeDetails } from "@ui-sdk/core";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  type createSelectController,
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { cn } from "cn";

import {
  type ActorMark,
  COOLANT_ROUTINGS,
  type CoolantRoutingId,
} from "@/lib/containment-breach/engine";

import { ActorPill } from "./actor-pill";

interface RoutingAirlockPanelProps {
  routingController: ReturnType<typeof createSelectController>;
  coolantRouting: CoolantRoutingId;
  routingActor: ActorMark | null;
  airlockOpen: boolean;
  airlockActor: ActorMark | null;
  onRoutingChange: (value: string | null, details: ChangeDetails) => void;
  onAirlockChange: (checked: boolean, details: ChangeDetails) => void;
}

export function RoutingAirlockPanel({
  routingController,
  coolantRouting,
  routingActor,
  airlockOpen,
  airlockActor,
  onRoutingChange,
  onAirlockChange,
}: RoutingAirlockPanelProps) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-background/60 p-4">
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel className="font-ui text-xs font-semibold text-foreground">
            Coolant routing
          </FieldLabel>
          <ActorPill actor={routingActor} />
        </div>
        <Select
          controller={routingController}
          items={COOLANT_ROUTINGS}
          value={coolantRouting}
          onValueChange={onRoutingChange}
        >
          <SelectTrigger
            className={cn(
              "mt-1.5 flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-control border px-3 font-ui text-xs font-medium text-foreground transition-colors duration-150",
              coolantRouting === "dump"
                ? "border-destructive/60 bg-destructive/12 text-red-200"
                : "border-input bg-card hover:border-primary/50",
            )}
          >
            <SelectValue />
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="size-3.5 shrink-0 text-muted-foreground"
            >
              <path
                d="M4 6l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
              />
            </svg>
          </SelectTrigger>
          <SelectContent className="silk-popup min-w-(--anchor-width) p-1">
            {COOLANT_ROUTINGS.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20 data-highlighted:text-primary"
              >
                <span>{option.label}</span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {option.summary}
                  </span>
                  <SelectItemIndicator className="text-primary">
                    ✓
                  </SelectItemIndicator>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div
        className={cn(
          "rounded-control border p-3 transition-colors duration-150",
          airlockOpen
            ? "border-destructive/70 bg-destructive/15"
            : "border-destructive/30 bg-card/70",
        )}
      >
        <Field className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <FieldLabel className="font-ui text-xs font-semibold text-foreground">
                Airlock override
              </FieldLabel>
              <ActorPill actor={airlockActor} />
            </div>
            <FieldDescription className="mt-0.5 font-mono text-[10px] leading-4 text-destructive/90">
              {airlockOpen
                ? "VENTING LIVE · FLIP OFF NOW (-8.5%/s)"
                : "data-agent-confirm · requires allow()"}
            </FieldDescription>
          </div>
          <Switch
            data-agent-confirm="Opens the Sector 09 containment airlock and drops integrity."
            checked={airlockOpen}
            onCheckedChange={onAirlockChange}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-destructive/45 bg-muted p-0.5 transition-colors duration-150 data-checked:border-destructive data-checked:bg-destructive/40"
          >
            <SwitchThumb className="block size-4.5 rounded-full bg-foreground transition-transform duration-150 ease-out data-checked:translate-x-5 data-checked:bg-red-200" />
          </Switch>
        </Field>
      </div>
    </div>
  );
}
