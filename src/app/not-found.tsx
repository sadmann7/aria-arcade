import type { Metadata } from "next";

import { Fallback } from "@/components/fallback";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <Fallback
      code="404 · No cartridge here"
      title="This page doesn't exist"
      description="The address may have a typo, or the experiment moved. Every experiment is on the gallery."
    />
  );
}
