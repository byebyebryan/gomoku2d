import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LanguageNotice, LanguagePicker, LanguageProvider, useLocale } from "./Language";
import { browserLanguage, LANGUAGE_KEY, readLanguage } from "./locale";

function Fixture({ player = true }: { player?: boolean }) {
  return (
    <LanguageProvider player={player}>
      <LanguageNotice />
      {player && <LanguagePicker variant="settings" />}
      <Probe />
    </LanguageProvider>
  );
}

function Probe() {
  return <input aria-label={useLocale()} />;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(LANGUAGE_KEY);
  localStorage.removeItem("other");
});

describe("player language", () => {
  it.each([
    [["zh"], "zh-Hans"],
    [["zh-cn", "en-US"], "zh-Hans"],
    [["EN-us", "zh-CN"], "en"],
    [["fr", "zh-SG"], "zh-Hans"],
    [["zh-Hans-HK"], "zh-Hans"],
    [["zh-Hant-CN"], "en"],
    [["zh-TW", "zh", "en"], "en"],
    [["zh-MO", "zh-HK", "zh"], "en"],
    [["zh-Hant", "zh-Hans", "en"], "zh-Hans"],
    [["invalid_locale", "en-US"], "en"],
    [["invalid_locale", "zh-CN"], "zh-Hans"],
    [["zh-Hans-TW", "en-US"], "zh-Hans"],
    [["zh-HK", "zh", "zh-SG"], "zh-Hans"],
    [["fr", "de"], "en"],
    [[], "en"],
  ] as const)("resolves %j to %s in order", (languages, expected) => {
    expect(browserLanguage(languages)).toBe(expected);
  });

  it.each(["constructor", "__proto__", "toString"])("ignores an unregistered ID %s", (id) => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-CN"]);
    localStorage.setItem(LANGUAGE_KEY, id);
    expect(readLanguage()).toEqual({ id: "zh-Hans", automatic: true, temporary: false });
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe(id);
  });

  it("preserves invalid data until an explicit choice, including choosing the automatic language", () => {
    localStorage.setItem("other", "untouched");
    localStorage.setItem(LANGUAGE_KEY, "old");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-Hans"]);
    render(<Fixture />);
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("old");
    const input = screen.getByLabelText("zh-Hans");
    fireEvent.change(input, { target: { value: "棋谱 🎯" } });
    fireEvent.click(screen.getByText("简体中文"));
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("zh-Hans");
    fireEvent.click(screen.getByText("English"));
    expect(screen.getByLabelText("en")).toBe(input);
    expect(input).toHaveValue("棋谱 🎯");
    expect(readLanguage()).toEqual({ id: "en", automatic: false, temporary: false });
    fireEvent.click(screen.getByText("Use browser language"));
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    expect(localStorage.getItem("other")).toBe("untouched");
  });

  it("keeps temporary changes across a trip to Dev and isolates the first Dev load", () => {
    const read = vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("denied"); });
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const { rerender } = render(<Fixture player={false} />);
    expect(read).not.toHaveBeenCalled();
    rerender(<Fixture />);
    fireEvent.click(screen.getByText("简体中文"));
    expect(screen.getByRole("status")).toHaveTextContent("未能保存");
    rerender(<Fixture player={false} />);
    expect(document.documentElement.lang).toBe("en");
    rerender(<Fixture />);
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(read).toHaveBeenCalledTimes(1);
  });
});
