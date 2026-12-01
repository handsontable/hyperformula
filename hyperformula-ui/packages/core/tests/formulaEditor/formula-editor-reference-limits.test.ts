import { describe, expect, it } from "vitest";
import { createEditorHarness } from "../helpers";

function engineWithLimits(maxColumns: number, maxRows: number) {
  return {
    getConfig() {
      return { maxColumns, maxRows };
    },
  };
}

describe("FormulaEditor comment transform with the engine's reference limits", () => {
  it("converts a comment after a reference past 40,000 rows when the engine allows it", () => {
    const { host, editor, destroy } = createEditorHarness({
      hyperformula: engineWithLimits(18_278, 100_000),
    });

    editor.setValue('=A50000 + N("note")');

    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toBe("=A50000 // note");
    expect(editor.getValue()).toBe('=A50000 + N("note")');
    expect(editor.normalizeFormula("=A50000 // note")).toBe('=A50000 + N("note")');

    destroy();
  });

  it("does not convert a comment after a reference past the engine's maxColumns", () => {
    const { editor, destroy } = createEditorHarness({
      hyperformula: engineWithLimits(100, 40_000),
    });

    editor.setValue("=CW1 // note");

    expect(editor.getValue()).toBe("=CW1 // note");

    destroy();
  });
});
