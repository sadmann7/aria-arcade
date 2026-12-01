import { act, cleanup, render } from "@testing-library/react";
// @vitest-environment jsdom
import { announce, prepareAnnouncements } from "@ui-sdk/core";
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";

import { AnnouncerReset } from "./announcer-reset";

const navigation = vi.hoisted(() => ({ pathname: "/calendar-snake" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function liveText() {
  return [...document.querySelectorAll("[aria-live]")].map(
    (region) => region.textContent,
  );
}

function Route({ greeting }: { greeting?: string }) {
  React.useEffect(() => {
    prepareAnnouncements(document);
    if (greeting) announce(greeting);
  }, [greeting]);
  return null;
}

function Layout({ greeting }: { greeting?: string }) {
  return (
    <React.StrictMode>
      <Route key={navigation.pathname} greeting={greeting} />
      <AnnouncerReset />
    </React.StrictMode>
  );
}

function wait() {
  act(() => {
    vi.advanceTimersByTime(100);
  });
}

function navigate(rerender: (ui: React.ReactNode) => void, greeting?: string) {
  announce("Cake on Thursday.");
  navigation.pathname = navigation.pathname === "/" ? "/calendar-snake" : "/";
  rerender(<Layout greeting={greeting} />);
  wait();
}

it("clears what the last route announced when the route changes", () => {
  vi.useFakeTimers();
  const { rerender } = render(<Layout />);
  announce("Ate the cake.");
  wait();
  expect(liveText()).toContain("Ate the cake.");

  navigate(rerender);
  expect(liveText()).toEqual(["", ""]);
});

it("keeps what the new route announces as it mounts", () => {
  vi.useFakeTimers();
  const { rerender } = render(<Layout />);

  navigate(rerender, "Menu Tetris ready.");
  expect(liveText()).toEqual(["Menu Tetris ready.", ""]);
});
