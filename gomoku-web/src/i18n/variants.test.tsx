import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HomeRoute } from "../routes/HomeRoute";
import { LanguagePicker, LanguageProvider, useLocale, useMessages } from "./Language";
import { playerCatalog } from "./common";
import { browserLanguage, LANGUAGE_KEY, readLanguage, takeLanguageFromUrl, type Messages } from "./locale";

// Install another pack only in this test module. Its ID deliberately isn't
// a locale. Production has no test flag or special route for extra packs.
vi.mock("./languages", async (importOriginal) => {
  const real = await importOriginal<typeof import("./languages")>();
  return { ...real, variants: { ...real.variants, test_copy: { label: "测试语", base: "zh-Hans" } } };
});

vi.mock("./shell", async (importOriginal) => {
  const { shell } = await importOriginal<typeof import("./shell")>();
  const { catalog } = await import("./locale");
  const source = {
    ...shell,
    test_copy: { gameTitle: "测试棋局" },
  } satisfies Messages<typeof shell.en, "test_copy">;
  return { shell: catalog(source) };
});

const en = {
  prompt: { title: "Title", description: "Description" },
  moves: (n: number) => `Moves: ${n}`,
  lines: ["English"],
};
const source = {
  en,
  "zh-Hans": { prompt: { title: "标题", description: "说明" }, moves: (n) => `${n} 手`, lines: ["甲", "乙"] },
  test_copy: { prompt: { title: "试读" }, moves: (n) => `手数 ${n}`, lines: ["丙"] },
} satisfies Messages<typeof en, "test_copy">;
const copy = playerCatalog(source);

function Probe() {
  const t = useMessages(copy);
  const locale = useLocale();
  return (
    <>
      <LanguagePicker />
      <output>{[t.home, t.prompt.title, t.prompt.description, t.moves(27), ...t.lines].join(" · ")}</output>
      <input aria-label={locale} />
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(LANGUAGE_KEY);
  document.title = "";
});

describe("opt-in language packs", () => {
  it("can open a registered variant by URL without saving its ID or its base", () => {
    localStorage.setItem(LANGUAGE_KEY, "en");
    history.replaceState(null, "", "/?lang=test_copy");
    render(
      <LanguageProvider player initialLanguage={takeLanguageFromUrl()}>
        <Probe />
        <LanguagePicker variant="settings" />
      </LanguageProvider>,
    );
    expect(screen.getByRole("combobox")).toHaveValue("test_copy");
    expect(screen.getByRole("button", { name: "测试语" })).toHaveAccessibleDescription(/再选一次「测试语」/);
    expect(screen.getByRole("status")).toHaveTextContent("试读");
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("en");
  });

  it("uses a base pack for browser preferences, including a tag that resembles a pack ID", () => {
    expect(browserLanguage(["test_copy", "zh-CN"])).toBe("zh-Hans");
    expect(browserLanguage(["zh-Hans-x-test", "en"])).toBe("zh-Hans");
    expect(browserLanguage(["zh-TW", "zh"])).toBe("en");
  });

  it("switches between packs with the same locale without resetting a draft or mutating the base", () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-CN"]);
    render(<LanguageProvider player><Probe /></LanguageProvider>);
    const picker = screen.getByRole("combobox", { name: "界面语言" });
    const input = screen.getByLabelText("zh-Hans");
    fireEvent.change(input, { target: { value: "第 27 手" } });
    expect(picker).toHaveValue("zh-Hans");
    expect(screen.getByRole("option", { name: "测试语" })).toHaveAttribute("lang", "zh-Hans");
    expect(screen.getByRole("status")).toHaveTextContent("首页 · 标题 · 说明 · 27 手 · 甲 · 乙");

    fireEvent.change(picker, { target: { value: "test_copy" } });
    expect(readLanguage()).toEqual({ id: "test_copy", automatic: false, source: "preference" });
    expect(screen.getByRole("status")).toHaveTextContent("首页 · 试读 · 说明 · 手数 27 · 丙");
    expect(document.documentElement.lang).toBe("zh-Hans");
    expect(screen.getByLabelText("zh-Hans")).toBe(input);
    expect(input).toHaveValue("第 27 手");
    fireEvent.change(picker, { target: { value: "en" } });
    expect(screen.getByRole("combobox", { name: "Interface language" })).toBe(picker);
    expect(screen.getByLabelText("en")).toBe(input);
    fireEvent.change(picker, { target: { value: "zh-Hans" } });
    expect(screen.getByRole("status")).toHaveTextContent("首页 · 标题 · 说明 · 27 手 · 甲 · 乙");
  });

  it("uses one title for Home and the tab, restores the pack by ID and clears only the explicit preference", () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["zh-CN"]);
    const home = render(<MemoryRouter><LanguageProvider player><HomeRoute /></LanguageProvider></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "五子棋" })).toBeInTheDocument();
    expect(document.title).toMatch(/^五子棋 — /);
    fireEvent.click(screen.getByRole("button", { name: "测试语" }));
    expect(screen.getByRole("heading", { name: "测试棋局" })).toBeInTheDocument();
    expect(document.title).toMatch(/^测试棋局 — /);
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("test_copy");
    home.unmount();

    render(<LanguageProvider player><LanguagePicker variant="settings" /></LanguageProvider>);
    expect(screen.getByRole("button", { name: "测试语", pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "跟随浏览器" }));
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    expect(readLanguage()).toEqual({ id: "zh-Hans", automatic: true, source: "preference" });
    expect(screen.getByRole("button", { name: "测试语", pressed: false })).toBeInTheDocument();
  });
});
