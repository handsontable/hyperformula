import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import type { DemoDescriptor } from "./demos";
import { editorTextarea } from "./drivers";

const NARROW_VIEWPORT = { width: 300, height: 700 };

async function openEditor(page: Page, descriptor: DemoDescriptor): Promise<Locator> {
  await page.goto(descriptor.url);
  const editor = editorTextarea(page);

  await editor.waitFor({ timeout: 15_000 });
  await editor.click();

  return editor;
}

function suggestionOption(page: Page, name: string): Locator {
  return page
    .getByRole("listbox", { name: "Formula suggestions" })
    .getByRole("option")
    .filter({ has: page.getByText(name, { exact: true }) });
}

async function pressAndRelease(page: Page, from: Locator, to: Locator): Promise<void> {
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();

  if (!fromBox || !toBox) {
    throw new Error("expected both rows to be rendered");
  }

  await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height / 2);
  await page.mouse.up();
}

export function runA11ySuite(descriptor: DemoDescriptor): void {
  test.describe(`formula-builder a11y: ${descriptor.framework}/${descriptor.adapter}`, () => {
    test("exposes the editor as a named textbox, not a combobox", async ({ page }) => {
      const editor = await openEditor(page, descriptor);

      await expect(page.getByRole("textbox", { name: "Formula editor" })).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Formula editor" })).toHaveCount(0);
      await expect(editor).not.toHaveAttribute("role");
      await expect(editor).not.toHaveAttribute("aria-controls");

      await editor.fill("=SU");
      const listbox = page.getByRole("listbox", { name: "Formula suggestions" });

      await expect(listbox).toBeVisible();
      await expect(editor).toHaveAttribute(
        "aria-controls",
        (await listbox.getAttribute("id")) ?? "",
      );

      await editor.press("Escape");
      await expect(editor).not.toHaveAttribute("aria-controls");
    });

    test("points aria-activedescendant at the new first suggestion after a refilter", async ({
      page,
    }) => {
      const editor = await openEditor(page, descriptor);

      await editor.fill("=SUM");
      await expect(editor).toHaveAttribute("aria-activedescendant", /.+/);
      const before = await editor.getAttribute("aria-activedescendant");

      await editor.press("I");
      await expect(editor).not.toHaveAttribute("aria-activedescendant", before ?? "");

      const after = await editor.getAttribute("aria-activedescendant");

      await expect(page.locator(`[id="${after}"]`)).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(`[id="${after}"]`)).toContainText("SUMIF");
    });

    test("accepts a suggestion on click, not on press", async ({ page }) => {
      const editor = await openEditor(page, descriptor);

      await editor.fill("=SUMI");
      const option = suggestionOption(page, "SUMIFS");

      await expect(option).toBeVisible();
      const box = await option.boundingBox();

      if (!box) {
        throw new Error("expected the SUMIFS row to be rendered");
      }

      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();

      await expect(editor).toHaveValue("=SUMI");
      await expect(option).toBeVisible();
      await expect(editor).toBeFocused();

      await page.mouse.up();

      await expect(editor).toHaveValue("=SUMIFS()");
      await expect(editor).toBeFocused();
    });

    test("accepts nothing when a press on one row is released on another", async ({ page }) => {
      const editor = await openEditor(page, descriptor);

      await editor.fill("=SUMI");
      const first = suggestionOption(page, "SUMIF");
      const second = suggestionOption(page, "SUMIFS");

      await expect(second).toBeVisible();
      await pressAndRelease(page, first, second);

      await expect(editor).toHaveValue("=SUMI");
      await expect(second).toBeVisible();
    });

    test("leaves the function help with Tab or Shift+Tab back to the editor", async ({ page }) => {
      const editor = await openEditor(page, descriptor);

      await editor.fill("=SUM(1");
      const dialog = page.getByRole("dialog", { name: "SUM function help" });
      const region = dialog.getByRole("region", { name: /^SUM\b/ });

      await expect(dialog).toBeVisible();

      await editor.press("F6");
      await expect(region).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(editor).toBeFocused();

      await editor.press("F6");
      await expect(region).toBeFocused();
      const stops = await dialog.locator('[tabindex="0"], a[href], button').count();

      for (let i = 0; i < stops; i += 1) {
        await page.keyboard.press("Tab");
      }

      await expect(editor).toBeFocused();
      await expect(dialog).toBeVisible();
    });

    test("keeps the function help inside a narrow viewport", async ({ page }) => {
      await page.setViewportSize(NARROW_VIEWPORT);
      const editor = await openEditor(page, descriptor);

      await editor.fill("=SUM(1");
      const dialog = page.getByRole("dialog", { name: "SUM function help" });

      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();

      if (!box) {
        throw new Error("expected the function help to be rendered");
      }

      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(NARROW_VIEWPORT.width);
    });
  });
}
