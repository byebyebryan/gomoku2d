import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ComposingInput } from "./ComposingInput";

afterEach(cleanup);

it("keeps composition out of a live profile and applies the public limit to committed code points", () => {
  const commit = vi.fn();
  const command = vi.fn();
  const original = "棋".repeat(79);
  const view = (label: string) => (
    <div onKeyDown={command}>
      <ComposingInput aria-label={label} value={original} limit={80} onCommit={commit} />
    </div>
  );
  const { rerender } = render(view("Public name"));
  const input = screen.getByRole("textbox");
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: original + "shou" } });
  fireEvent.keyDown(input, { key: "Escape" });
  rerender(view("公开名字"));
  expect(screen.getByLabelText("公开名字")).toHaveValue(original + "shou");
  expect(command).not.toHaveBeenCalled();
  expect(commit).not.toHaveBeenCalled();
  fireEvent.compositionEnd(input, { target: { value: original + "🎯棋" } });
  expect(commit).toHaveBeenCalledExactlyOnceWith(original + "🎯");
});

it("drops unconfirmed text on blur and keeps the local field free of public limits", () => {
  const commit = vi.fn();
  render(<ComposingInput value="Guest" onCommit={commit} />);
  const input = screen.getByRole("textbox");
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "wei" } });
  fireEvent.blur(input);
  expect(input).toHaveValue("Guest");
  expect(commit).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "访客".repeat(45) } });
  expect(commit).toHaveBeenCalledWith("访客".repeat(45));
});
