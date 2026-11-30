"use client";

import { prepareAnnouncements } from "@ui-sdk/core";
import { usePathname } from "next/navigation";
import * as React from "react";

export function AnnouncerReset() {
  const pathname = usePathname();

  // UI SDK's announce() keeps its live regions on <body>, outside React, so they outlive a route.
  React.useLayoutEffect(
    () => {
      prepareAnnouncements(document);
      return () => {
        for (const region of document.querySelectorAll(
          "[data-ui-sdk-announcer]",
        )) {
          region.remove();
        }
      };
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
    [pathname],
  );

  return null;
}
