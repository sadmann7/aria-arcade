"use client";

import { Fallback, fallbackButtonClassName } from "@/components/fallback";

interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

export default function ErrorPage({ retry }: ErrorPageProps) {
  return (
    <Fallback
      code="Error · The cartridge crashed"
      title="Something broke"
      description="This experiment hit an error it couldn't recover from. Try it again, or pick another one."
    >
      <button type="button" onClick={retry} className={fallbackButtonClassName}>
        Try again
      </button>
    </Fallback>
  );
}
