import type { ChangeDetails } from "@ui-sdk/core";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@ui-sdk/react/otp-input";
import { Toggle } from "@ui-sdk/react/toggle";
import { cn } from "cn";

import type { ActorMark } from "@/lib/containment-breach/engine";

import { ActorPill } from "./actor-pill";

interface CipherJammerPanelProps {
  targetScramCode: string;
  cipherInput: string;
  cipherActor: ActorMark | null;
  cipherFeedback: string | null;
  jammerCharge: number;
  isJammerActive: boolean;
  onCipherChange: (value: string, details: ChangeDetails) => void;
  onScram: () => void;
  onJammerToggle: (pressed: boolean) => void;
}

export function CipherJammerPanel({
  targetScramCode,
  cipherInput,
  cipherActor,
  cipherFeedback,
  jammerCharge,
  isJammerActive,
  onCipherChange,
  onScram,
  onJammerToggle,
}: CipherJammerPanelProps) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-background/60 p-4">
      <Field data-agent-secret="">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <FieldLabel className="font-ui text-xs font-semibold text-foreground">
              Override cipher
            </FieldLabel>
            <ActorPill actor={cipherActor} />
          </div>
          <span
            data-agent-hidden=""
            className="rounded-[2px] border border-amber-400/45 bg-amber-400/12 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-amber-200 tabular-nums"
          >
            SCRAM {targetScramCode}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <OTPInput
            maxLength={4}
            pattern="digits"
            value={cipherInput}
            onValueChange={onCipherChange}
            className="relative inline-flex"
          >
            <OTPInputGroup className="flex items-center gap-1.5">
              {[0, 1, 2, 3].map((index) => (
                <OTPInputSlot
                  key={index}
                  index={index}
                  className="relative grid size-10 place-items-center rounded-control border border-input bg-card font-mono text-base font-semibold text-foreground tabular-nums transition-colors duration-100 data-active:border-primary data-active:ring-2 data-active:ring-ring/40 data-fake-caret:after:block data-fake-caret:after:h-4 data-fake-caret:after:w-0.5 data-fake-caret:after:animate-pulse data-fake-caret:after:bg-primary data-fake-caret:after:content-[''] data-filled:border-primary/60"
                />
              ))}
            </OTPInputGroup>
          </OTPInput>

          <div data-agent-hidden="">
            <Button
              onClick={onScram}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control border border-primary/50 bg-primary/15 px-3 font-ui text-xs font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/25 active:scale-[0.97]"
            >
              Execute SCRAM
            </Button>
          </div>
        </div>

        <FieldDescription className="mt-1.5 font-mono text-[10px] leading-4 text-muted-foreground">
          {cipherFeedback ??
            'data-agent-secret · snapshot() reads "[redacted]"'}
        </FieldDescription>
      </Field>

      <div
        data-agent-hidden=""
        className="flex items-center justify-between gap-3 rounded-control border border-divider bg-card/70 px-3 py-2.5"
      >
        <div className="min-w-0 flex-1">
          <Meter value={Math.round(jammerCharge)} min={0} max={100}>
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
              <MeterLabel>Jammer charge · details.cancel()</MeterLabel>
              <MeterValue className="tabular-nums" />
            </div>
            <MeterTrack className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
              <MeterIndicator
                className={cn(
                  "h-full transition-[width] duration-150 ease-out",
                  isJammerActive ? "bg-amber-400" : "bg-primary/80",
                )}
              />
            </MeterTrack>
          </Meter>
        </div>

        <Toggle
          aria-keyshortcuts="J"
          pressed={isJammerActive}
          onPressedChange={onJammerToggle}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-control border border-border bg-background/80 px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,border-color,color,transform] duration-150 hover:border-amber-400/60 active:scale-[0.97] data-pressed:border-amber-400 data-pressed:bg-amber-400/20 data-pressed:text-amber-200"
        >
          Jam AI <span aria-hidden="true">[J]</span>
        </Toggle>
      </div>
    </div>
  );
}
