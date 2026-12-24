import { createContext } from "react";

import type { LanguageId } from "../i18n/locale";

// One reading lasts for the page, including trips to the developer UI.
// A remounted route can resume the same store. Keep narration out of
// profiles, matches and replays.
export function createUndoStory() {
  let home: LanguageId | undefined;
  let told = false;
  const rounds = new WeakMap<object, { opening?: LanguageId; round: LanguageId }>();

  return {
    readHome(language: LanguageId) {
      home = language;
    },
    startRound(match: object, language: LanguageId, kind: "new" | "swap") {
      // New game can reuse the store. Only swapping colors carries its
      // opening forward, including a direct entry that never saw Home.
      const previous = kind === "swap" ? rounds.get(match) : undefined;
      rounds.set(match, { opening: previous ? previous.opening : home, round: language });
    },
    // Call only after a successful undo in a pack that has a reply.
    claimReply(match: object, language: LanguageId) {
      const start = rounds.get(match);
      if (told || start?.opening !== language || start.round !== language) return false;
      told = true;
      return true;
    },
  };
}

export const UndoStory = createContext<ReturnType<typeof createUndoStory> | null>(null);
