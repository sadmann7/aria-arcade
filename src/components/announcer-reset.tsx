"use client";

import { usePathname } from "next/navigation";
import * as React from "react";

export function AnnouncerReset() {
  return <RouteAnnouncements key={usePathname()} />;
}

function RouteAnnouncements() {
  // UI SDK's announce() keeps its live regions on <body>, outside React, so they outlive a route.
  React.useLayoutEffect(
    () => () => {
      for (const region of document.querySelectorAll(
        "[data-ui-sdk-announcer]",
      )) {
        region.remove();
      }
    },
    [],
  );

  return null;
}
