import * as React from "react";

export function useScrollFrame() {
  const frameRef = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    },
    [],
  );

  return React.useCallback((callback: () => void) => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
    }
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      callback();
    });
  }, []);
}
