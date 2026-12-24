import type { Locator, Page } from "@playwright/test";

export function languagePicker(scope: Page | Locator) {
  return scope.getByRole("combobox", { name: /^(Interface language|界面语言)$/ });
}
