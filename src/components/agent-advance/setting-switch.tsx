"use client";

import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import * as React from "react";

interface SettingSwitchProps {
  label: string;
  isChecked: boolean;
  isDisabled?: boolean;
  description?: string;
  onCheckedChange: (isChecked: boolean) => void;
}

export function SettingSwitch({
  label,
  isChecked,
  isDisabled,
  description,
  onCheckedChange,
}: SettingSwitchProps) {
  const descriptionId = React.useId();
  return (
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-2 font-ui text-sm leading-5 whitespace-nowrap">
        <Switch
          checked={isChecked}
          disabled={isDisabled}
          aria-describedby={description ? descriptionId : undefined}
          onCheckedChange={(checked) => onCheckedChange(checked)}
          className="inline-flex h-[22px] w-9 shrink-0 items-center rounded-full bg-white/15 p-[3px] transition-colors data-checked:bg-primary data-disabled:opacity-50 motion-reduce:transition-none"
        >
          <SwitchThumb className="size-4 rounded-full bg-foreground shadow-[0_1px_2px_#00000066] transition-transform data-checked:translate-x-3.5 data-checked:bg-white motion-reduce:transition-none" />
        </Switch>
        {label}
      </label>
      {description ? (
        <span id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </span>
      ) : null}
    </div>
  );
}
