// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { experiments } from "@/lib/experiments";
import { playShelfSound } from "@/lib/shelf-sounds";

import { Launcher } from "./launcher";

vi.mock("@/lib/shelf-sounds", () => ({ playShelfSound: vi.fn() }));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia ??= () => ({ matches: false }) as unknown as MediaQueryList;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "");
});

function cartridges() {
  return within(
    screen.getByRole("toolbar", { name: "Experiments" }),
  ).getAllByRole("link");
}

it("puts one cartridge per experiment on the shelf, linked to its page", () => {
  render(<Launcher experiments={experiments} />);
  const links = cartridges();
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    experiments.map((experiment) => `/${experiment.slug}`),
  );
  for (const experiment of experiments) {
    expect(
      within(screen.getByRole("toolbar")).getByRole("link", {
        name: experiment.title,
      }),
    ).not.toBeNull();
  }
});

it("describes each cartridge with its experiment's description", () => {
  render(<Launcher experiments={experiments} />);
  for (const [index, link] of cartridges().entries()) {
    const description = document.getElementById(
      link.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe(experiments[index]?.description);
  }
});

it("moves between cartridges with the arrow keys, Home and End", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const links = cartridges();

  act(() => links[0]?.focus());
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(links[1]);
  await user.keyboard("{End}");
  expect(document.activeElement).toBe(links.at(-1));
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(links[0]);
  await user.keyboard("{ArrowLeft}");
  expect(document.activeElement).toBe(links.at(-1));
});

it("browses with the arrow keys before anything has focus", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const links = cartridges();

  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(links[1]);

  act(() => (document.activeElement as HTMLElement).blur());
  await user.keyboard("{ArrowLeft}");
  expect(document.activeElement).toBe(links[0]);
});

it("plays the active cartridge with Enter before anything has focus", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const onClick = vi.fn((event: MouseEvent) => event.preventDefault());
  cartridges()[0]?.addEventListener("click", onClick);

  await user.keyboard("{Enter}");
  expect(onClick).toHaveBeenCalledOnce();
});

it("leaves the arrow keys alone while another control has focus", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const play = screen.getByRole("link", { name: /^Play / });

  act(() => play.focus());
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(play);
});

it("keeps the shelf to one tab stop", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);

  act(() => cartridges()[1]?.focus());
  await user.tab();
  expect(screen.getByRole("toolbar").contains(document.activeElement)).toBe(
    false,
  );
});

it("shows the focused cartridge in the detail panel", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const [first, second] = experiments;
  if (!first || !second) throw new Error("Needs two experiments.");

  expect(
    screen.getByRole("link", { name: `Play ${first.title}` }),
  ).toHaveProperty("pathname", `/${first.slug}`);
  act(() => cartridges()[0]?.focus());
  await user.keyboard("{ArrowRight}");
  expect(
    screen.getByRole("link", { name: `Play ${second.title}` }),
  ).toHaveProperty("pathname", `/${second.slug}`);
});

it("keeps the detail panel on the focused cartridge while the pointer hovers another", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const [, second, third] = experiments;
  if (!second || !third) throw new Error("Needs three experiments.");

  act(() => cartridges()[1]?.focus());
  await user.hover(cartridges()[2] as HTMLElement);
  expect(
    screen.getByRole("link", { name: `Play ${second.title}` }),
  ).toHaveProperty("pathname", `/${second.slug}`);
  expect(
    screen.queryByRole("link", { name: `Play ${third.title}` }),
  ).toBeNull();
});

it("puts focus back on the cartridge a history entry opened", () => {
  const [, second] = experiments;
  if (!second) throw new Error("Needs two experiments.");
  window.history.replaceState(
    {
      launcherPlace: { slug: second.slug, shelfScroll: 240, pageScroll: 300 },
    },
    "",
  );
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

  render(<Launcher experiments={experiments} />);
  expect(document.activeElement).toBe(cartridges()[1]);
  expect(screen.getByRole("toolbar").scrollLeft).toBe(240);
  expect(
    screen.getByRole("link", { name: `Play ${second.title}` }),
  ).toHaveProperty("pathname", `/${second.slug}`);
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 300 }));
  expect(window.history.state).not.toHaveProperty("launcherPlace");
});

it("moves the selection to the cartridge in view once the shelf stops scrolling", () => {
  render(<Launcher experiments={experiments} />);
  const shelf = screen.getByRole("toolbar");
  const fifth = experiments[4];
  if (!fifth) throw new Error("Needs five experiments.");
  shelf.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 300);
  for (const [index, card] of cartridges().entries()) {
    card.getBoundingClientRect = () =>
      new DOMRect(index * 220 - shelf.scrollLeft, 0, 196, 272);
  }

  act(() => cartridges()[0]?.focus());
  shelf.scrollLeft = 880;
  act(() => {
    shelf.dispatchEvent(new Event("scroll"));
  });
  expect(document.activeElement).toBe(cartridges()[0]);
  act(() => {
    shelf.dispatchEvent(new Event("scrollend"));
  });
  expect(
    screen.getByRole("link", { name: `Play ${fifth.title}` }),
  ).toHaveProperty("pathname", `/${fifth.slug}`);
  expect(screen.getByText(`5 / ${experiments.length}`)).not.toBeNull();
  expect(document.activeElement).toBe(cartridges()[4]);
});

it("keeps the selection while most of its cartridge is still in view", () => {
  render(<Launcher experiments={experiments} />);
  const shelf = screen.getByRole("toolbar");
  const [first] = experiments;
  if (!first) throw new Error("Needs an experiment.");
  shelf.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 300);
  for (const [index, card] of cartridges().entries()) {
    card.getBoundingClientRect = () =>
      new DOMRect(index * 220 - shelf.scrollLeft, 0, 196, 272);
  }

  shelf.scrollLeft = 60;
  act(() => {
    shelf.dispatchEvent(new Event("scrollend"));
  });
  expect(
    screen.getByRole("link", { name: `Play ${first.title}` }),
  ).toHaveProperty("pathname", `/${first.slug}`);
});

function layOutShelf(scrollLeft: number) {
  const shelf = screen.getByRole("toolbar");
  Object.defineProperties(shelf, {
    clientWidth: { configurable: true, value: 1000 },
    scrollWidth: { configurable: true, value: 1800 },
  });
  shelf.scrollLeft = scrollLeft;
  const scrollBy = vi.fn();
  shelf.scrollBy = scrollBy;
  act(() => {
    shelf.dispatchEvent(new Event("scroll"));
  });
  return scrollBy;
}

function shelfButton(name: string) {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}

it("pages the shelf forward and back with its buttons", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);

  const scrollForward = layOutShelf(0);
  expect(shelfButton("Scroll experiments back").disabled).toBe(true);
  await user.click(shelfButton("Scroll experiments forward"));
  expect(scrollForward).toHaveBeenLastCalledWith(
    expect.objectContaining({ left: 800 }),
  );

  const scrollBack = layOutShelf(800);
  expect(shelfButton("Scroll experiments forward").disabled).toBe(true);
  await user.click(shelfButton("Scroll experiments back"));
  expect(scrollBack).toHaveBeenLastCalledWith(
    expect.objectContaining({ left: -800 }),
  );
});

it("leaves the shelf buttons out of the tab order", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  layOutShelf(0);

  await user.tab();
  await user.tab();
  expect(cartridges()).toContain(document.activeElement);
});

it("says so when there are no experiments", () => {
  render(<Launcher experiments={[]} />);
  expect(screen.getByText("No experiments yet.")).not.toBeNull();
  expect(screen.queryByRole("toolbar")).toBeNull();
});

it("blips when the shelf gets keyboard focus and on each move", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);

  await user.keyboard("{ArrowRight}");
  await user.keyboard("{ArrowRight}");
  expect(vi.mocked(playShelfSound).mock.calls).toEqual([["select"], ["move"]]);
});
