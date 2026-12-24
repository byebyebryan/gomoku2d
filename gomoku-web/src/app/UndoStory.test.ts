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
    reading.startRound(store, home, "new");
    reading.startRound(store, round, "swap");
    expect(reading.claimReply(store, "laocheng")).toBe(speaks);
  });

  it("keeps the opening attached to its own match, without spending a later reply", () => {
    const reading = createUndoStory();
    const direct = {};
    reading.startRound(direct, "laocheng", "new");
    reading.readHome("laocheng");
    reading.startRound(direct, "laocheng", "swap");
    expect(reading.claimReply(direct, "laocheng")).toBe(false);
    const match = {};
    reading.startRound(match, "laocheng", "new");
    expect(reading.claimReply({}, "laocheng")).toBe(false);
    reading.startRound(match, "zh-Hans", "swap");
    expect(reading.claimReply(match, "laocheng")).toBe(false);
    reading.startRound(match, "laocheng", "swap");
    expect(reading.claimReply(match, "laocheng")).toBe(true);
    reading.startRound(match, "laocheng", "swap");
    expect(reading.claimReply(match, "laocheng")).toBe(false);
  });

  it("uses the latest Home line for a new game on the same store, without retelling it", () => {
    const reading = createUndoStory();
    const store = {};
    reading.readHome("zh-Hans");
    reading.startRound(store, "zh-Hans", "new");
    reading.readHome("laocheng");
    reading.startRound(store, "laocheng", "swap");
    expect(reading.claimReply(store, "laocheng")).toBe(false);
    reading.startRound(store, "laocheng", "new");
    expect(reading.claimReply(store, "laocheng")).toBe(true);
    reading.startRound(store, "laocheng", "new");
    expect(reading.claimReply(store, "laocheng")).toBe(false);
  });
});
