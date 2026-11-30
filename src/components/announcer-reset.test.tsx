import { act, cleanup, render } from "@testing-library/react";
// @vitest-environment jsdom
import { announce } from "@ui-sdk/core";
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

it("clears what the last route announced when the route changes", () => {
  vi.useFakeTimers();
  const { rerender } = render(<AnnouncerReset />);
  announce("Ate the cake.");
  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(liveText()).toContain("Ate the cake.");

  announce("Cake on Thursday.");
  navigation.pathname = "/";
  rerender(<AnnouncerReset />);
  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(liveText().join("")).toBe("");

  announce("Score 3.");
  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(liveText()).toContain("Score 3.");
});
