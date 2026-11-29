// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";

afterEach(cleanup);

it("links a missing page back to the gallery", () => {
  render(<NotFound />);
  expect(
    screen.getByRole("heading", { level: 1, name: "This page doesn't exist" }),
  ).not.toBeNull();
  expect(screen.getByRole("link", { name: "All experiments" })).toHaveProperty(
    "pathname",
    "/",
  );
});

it("offers a retry and a way back when an experiment crashes", async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  render(<ErrorPage error={new Error("Boom.")} retry={retry} />);

  expect(screen.getByRole("link", { name: "All experiments" })).toHaveProperty(
    "pathname",
    "/",
  );
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});
