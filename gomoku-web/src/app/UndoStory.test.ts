import { describe, expect, it } from "vitest";

import { createUndoStory } from "./UndoStory";

describe("first undo after the Home opening", () => {
  it.each([
    ["laocheng", "laocheng", true],
    ["laocheng", "zh-Hans", false],
    ["zh-Hans", "laocheng", false],
    ["zh-Hans", "zh-Hans", false],
  ] as const)("starts on %s and swaps colors in %s", (home, round, speaks) => {
    const reading = createUndoStory();
    const store = {};
    reading.readHome(home);
    reading.startRound(store, home);
    reading.startRound(store, round);
    expect(reading.claimReply(store, "laocheng")).toBe(speaks);
  });

  it("keeps the opening attached to its own match, without spending a later reply", () => {
    const reading = createUndoStory();
    const direct = {};
    reading.startRound(direct, "laocheng");
    reading.readHome("laocheng");
    expect(reading.claimReply(direct, "laocheng")).toBe(false);
    const match = {};
    reading.startRound(match, "laocheng");
    expect(reading.claimReply({}, "laocheng")).toBe(false);
    reading.startRound(match, "zh-Hans");
    expect(reading.claimReply(match, "laocheng")).toBe(false);
    reading.startRound(match, "laocheng");
    expect(reading.claimReply(match, "laocheng")).toBe(true);
    reading.startRound(match, "laocheng");
    expect(reading.claimReply(match, "laocheng")).toBe(false);
  });
});
