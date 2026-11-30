"use client";

import * as React from "react";

interface UseLoopClockOptions {
  isRunning: boolean;
  onFrame: (deltaMs: number) => void;
}

export function useLoopClock({ isRunning, onFrame }: UseLoopClockOptions) {
  const onTick = React.useEffectEvent(onFrame);

  React.useEffect(() => {
    if (!isRunning) return;

    let frameId = 0;
    let lastStamp = performance.now();

    function step(now: number) {
      const delta = Math.min(80, Math.max(0, now - lastStamp));
      lastStamp = now;
      onTick(delta);
      frameId = window.requestAnimationFrame(step);
    }

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [isRunning]);
}
