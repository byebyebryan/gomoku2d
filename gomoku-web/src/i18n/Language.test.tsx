import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LanguageNotice, LanguagePicker, LanguageProvider, useLocale } from "./Language";
import { browserLanguage, LANGUAGE_KEY, readLanguage, takeLanguageFromUrl } from "./locale";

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
  history.replaceState(null, "", "/");
  localStorage.removeItem(LANGUAGE_KEY);
  localStorage.removeItem("other");
});

describe("player language", () => {
  it.each([
    ["zh", "zh-Hans", "zh-Hans"],
    ["zh-Hans", "zh-Hans", "zh-Hans"],
    ["en", "en", "en"],
    ["laocheng", "laocheng", "zh-Hans"],
  ])(
    "consumes %s once without touching storage, the return state or the replay",
    (value, id, locale) => {
      const state = { idx: 2, usr: { page: 3 } };
      history.replaceState(state, "", `/play/replay/shared/?fromUid=abc&lang=${value}&fromPage=3#g2r1=ABC_-1`);
      const length = history.length;
      const read = vi.spyOn(localStorage, "getItem");
      const write = vi.spyOn(localStorage, "setItem");
      const remove = vi.spyOn(localStorage, "removeItem");
      const choice = takeLanguageFromUrl();
      expect(choice?.id).toBe(id);
      render(
        <LanguageProvider player initialLanguage={choice}>
          <LanguageNotice />
          <LanguagePicker variant="home" />
          <LanguagePicker />
        </LanguageProvider>,
      );
      expect(document.documentElement.lang).toBe(locale);
      expect(screen.queryByRole("status")).toBeNull();
      expect(read).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(location.pathname + location.search + location.hash).toBe("/play/replay/shared/?fromUid=abc&fromPage=3#g2r1=ABC_-1");
      expect(history.state).toEqual(state);
      expect(history.length).toBe(length);
      expect(takeLanguageFromUrl()).toBeNull();
    },
  );

  it.each(["", "lang", "lang=fr", "lang=zh-Hant", "lang=__proto__", "lang=constructor", "lang=zh&lang=en", "lang=en&lang=en"])(
    "ignores missing, unknown or ambiguous language hints in %s",
    (query) => {
      localStorage.setItem(LANGUAGE_KEY, "zh-Hans");
      history.replaceState(null, "", `/guide/?${query}#examples`);
      const original = location.href;
      expect(takeLanguageFromUrl()).toBeNull();
      expect(location.href).toBe(original);
      expect(readLanguage().id).toBe("zh-Hans");
    },
  );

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
    expect(readLanguage()).toEqual({ id: "zh-Hans", automatic: true, source: "preference" });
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
    fireEvent.click(screen.getByText("中文"));
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("zh-Hans");
    fireEvent.click(screen.getByText("English"));
    expect(screen.getByLabelText("en")).toBe(input);
    expect(input).toHaveValue("棋谱 🎯");
    expect(readLanguage()).toEqual({ id: "en", automatic: false, source: "preference" });
    fireEvent.click(screen.getByText("Use browser language"));
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    expect(localStorage.getItem("other")).toBe("untouched");
  });

  it("distinguishes a linked language from browser detection and a failed save", () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-CN"]);
    history.replaceState(null, "", "/settings/?lang=zh");
    render(
      <LanguageProvider player initialLanguage={takeLanguageFromUrl()}>
        <LanguageNotice />
        <LanguagePicker variant="settings" />
      </LanguageProvider>,
    );
    const chinese = screen.getByRole("button", { name: "中文", pressed: true });
    expect(chinese).toHaveAccessibleDescription(/再选一次「中文」/);
    expect(screen.queryByRole("status")).toBeNull();
    vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
    fireEvent.click(chinese);
    expect(screen.getByRole("status")).toHaveTextContent("未能保存");
    expect(chinese).not.toHaveAttribute("aria-describedby");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    fireEvent.click(chinese);
    expect(screen.queryByRole("status")).toBeNull();
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("zh-Hans");
  });

  it("keeps temporary changes across a trip to Dev and isolates the first Dev load", () => {
    const read = vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("denied"); });
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const { rerender } = render(<Fixture player={false} />);
    expect(read).not.toHaveBeenCalled();
    rerender(<Fixture />);
    fireEvent.click(screen.getByText("中文"));
    expect(screen.getByRole("status")).toHaveTextContent("未能保存");
    rerender(<Fixture player={false} />);
    expect(document.documentElement.lang).toBe("en");
    rerender(<Fixture />);
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(read).toHaveBeenCalledTimes(1);
  });
});
