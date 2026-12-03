// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Frame } from "./brand-sheet";

afterEach(cleanup);

function frameWidth(frame: string) {
  const { container } = render(<Frame frame={frame} />);
  return (container.firstElementChild as HTMLElement).style.width;
}

it("renders an icon frame at the size it asks for", () => {
  expect(frameWidth("app-cart-light-180")).toBe("180px");
});

it("caps an oversized frame", () => {
  expect(frameWidth("app-cart-light-10000000")).toBe("1024px");
});

it("raises a tiny frame to the smallest icon size", () => {
  expect(frameWidth("icon-cart-dark-1")).toBe("16px");
});

it("falls back to the default for a size that isn't a number", () => {
  expect(frameWidth("app-cart-light-1e7")).toBe("32px");
  expect(frameWidth("app-cart-light-huge")).toBe("32px");
  expect(frameWidth("app-cart-light-12px")).toBe("32px");
  expect(frameWidth("app-cart-light")).toBe("32px");
});
