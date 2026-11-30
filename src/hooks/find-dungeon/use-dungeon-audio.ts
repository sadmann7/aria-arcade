import * as React from "react";

import {
  createDungeonAudio,
  type DungeonAudio,
} from "@/lib/find-dungeon/audio";

export function useDungeonAudio() {
  const [hasSound, setHasSoundState] = React.useState(true);
  const hasSoundRef = React.useRef(hasSound);
  const audioRef = React.useRef<DungeonAudio | null>(null);

  React.useEffect(() => {
    audioRef.current = createDungeonAudio();
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  const playSound = React.useCallback(
    (action: (audio: DungeonAudio) => void) => {
      if (!hasSoundRef.current || !audioRef.current) return;
      action(audioRef.current);
    },
    [],
  );

  function setHasSound(pressed: boolean) {
    hasSoundRef.current = pressed;
    setHasSoundState(pressed);
  }

  return { hasSound, setHasSound, playSound };
}
