import { afterEach, beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { CN } from "../../../src/theme/classNames";
import { DEFAULT_PHRASES } from "../../../src/ui/phrases";
import { orderSuggestionItems, SuggestionsPopup } from "../../../src/ui/popup/suggestionsPopup";
import { clickElement, sel } from "../../helpers";

describe("orderSuggestionItems", () => {
  it("ranks prefix matches before substring matches, stable within each tier", () => {
    const items = [
      { value: "TAN" },
      { value: "BITAND" },
      { value: "COUNTA" },
      { value: "TaxRate", kind: "named" as const },
    ];
    expect(orderSuggestionItems(items, "Ta").map((item) => item.value)).toEqual([
      "TAN",
      "TaxRate",
      "BITAND",
      "COUNTA",
    ]);
  });

  it("matches case-insensitively", () => {
    const items = [{ value: "average" }, { value: "AVG" }];
    expect(orderSuggestionItems(items, "AV").map((item) => item.value)).toEqual(["average", "AVG"]);
  });

  it("returns items unchanged when prefix is empty", () => {
    const items = [{ value: "B" }, { value: "A" }];
    expect(orderSuggestionItems(items, "")).toBe(items);
  });
});

describe("SuggestionsPopup", () => {
  let selected: string[] = [];
  let closed = 0;
  let popup: SuggestionsPopup;

  beforeEach(() => {
    selected = [];
    closed = 0;
    popup = new SuggestionsPopup({
      onSelect: (item) => selected.push(item.value),
      onExplicitClose: () => closed++,
    });
  });

  afterEach(() => {
    popup.destroy();
  });

  it("opens with items and closes on hide without firing onExplicitClose", () => {
    popup.show([{ value: "SUM" }, { value: "SUMIF" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    expect(popup.isVisible()).toBe(true);
    popup.close();
    expect(popup.isVisible()).toBe(false);
    expect(closed).toBe(0);
  });

  it("ignores empty item list", () => {
    popup.show([], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    expect(popup.isVisible()).toBe(false);
  });

  it("clamps the active index when a re-show shrinks the item list", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };

    popup.show([{ value: "A" }, { value: "B" }, { value: "C" }], anchor);
    popup.move(1);
    popup.move(1);
    popup.show([{ value: "AB" }], anchor);

    const activeRow = document.querySelector<HTMLElement>(sel(CN.suggestionsItemActive));

    if (!activeRow) {
      throw new Error("expected an active suggestion row after the list shrank");
    }

    expect(activeRow.getAttribute("aria-selected")).toBe("true");
    popup.selectActive();
    expect(selected).toEqual(["AB"]);
  });

  it("keeps aria-activedescendant pointing at a rendered option after the list shrinks", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };
    const ariaStates: Array<{ activeOptionId: string | null }> = [];
    const ariaPopup = new SuggestionsPopup({
      onSelect: () => {},
      onExplicitClose: () => {},
      onAriaStateChange: (state) => ariaStates.push(state),
    });

    ariaPopup.show([{ value: "A" }, { value: "B" }, { value: "C" }], anchor);
    ariaPopup.move(1);
    ariaPopup.move(1);
    ariaPopup.show([{ value: "AB" }], anchor);

    const lastState = ariaStates[ariaStates.length - 1];

    if (!lastState || lastState.activeOptionId === null) {
      throw new Error("expected an aria state with an active option id");
    }

    expect(document.getElementById(lastState.activeOptionId)).not.toBeNull();
    ariaPopup.destroy();
  });

  it("changes aria-activedescendant when a refilter puts a different suggestion first", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };
    const activeIds: Array<string | null> = [];
    const ariaPopup = new SuggestionsPopup({
      onSelect: () => {},
      onExplicitClose: () => {},
      onAriaStateChange: (state) => activeIds.push(state.activeOptionId),
    });

    onTestFinished(() => ariaPopup.destroy());

    ariaPopup.show([{ value: "SUM" }, { value: "SUMIF" }], anchor, "SU");
    const beforeId = activeIds[activeIds.length - 1];

    ariaPopup.show([{ value: "SUMIF" }], anchor, "SUMI");
    const afterId = activeIds[activeIds.length - 1];

    if (!beforeId || !afterId) {
      throw new Error("expected an active option id before and after the refilter");
    }

    expect(afterId).not.toBe(beforeId);
    expect(document.getElementById(afterId)?.textContent).toBe("SUMIF");
  });

  it("gives each suggestion an id that is stable across refilters", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };

    popup.show([{ value: "SUM" }, { value: "SUMIF" }], anchor);
    const sumIfId = document.body.querySelectorAll(sel(CN.suggestionsItem))[1]?.id;

    popup.show([{ value: "SUMIF" }], anchor);
    const refilteredId = document.body.querySelector(sel(CN.suggestionsItem))?.id;

    expect(sumIfId).toBeTruthy();
    expect(refilteredId).toBe(sumIfId);
  });

  it("gives a function and a named expression with the same name different ids", () => {
    popup.show([{ value: "TAX" }, { value: "TAX", kind: "named" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const ids = Array.from(
      document.body.querySelectorAll(sel(CN.suggestionsItem)),
      (row) => row.id,
    );

    expect(new Set(ids).size).toBe(2);
  });

  it("escapes names into distinct ids that are safe to use as CSS selectors", () => {
    const names = ["CHISQ.DIST", "CHISQ_DIST", "CHISQ-DIST", "CHISQ\\DIST", "CHISQDIST"];

    popup.show(
      names.map((value) => ({ value })),
      { left: 0, top: 0, width: 0, height: 20, direction: "ltr" },
    );
    const ids = Array.from(
      document.body.querySelectorAll(sel(CN.suggestionsItem)),
      (row) => row.id,
    );

    expect(new Set(ids).size).toBe(names.length);

    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z][A-Za-z0-9_-]*$/);
    }
  });

  it("keeps option ids unique when the same suggestion is listed twice", () => {
    popup.show([{ value: "SUM" }, { value: "SUM" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const ids = Array.from(
      document.body.querySelectorAll(sel(CN.suggestionsItem)),
      (row) => row.id,
    );

    expect(new Set(ids).size).toBe(2);
  });

  it("scopes option ids to the popup instance", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };
    const otherPopup = new SuggestionsPopup({ onSelect: () => {}, onExplicitClose: () => {} });

    onTestFinished(() => otherPopup.destroy());

    popup.show([{ value: "SUM" }], anchor);
    otherPopup.show([{ value: "SUM" }], anchor);
    const ids = Array.from(
      document.body.querySelectorAll(sel(CN.suggestionsItem)),
      (row) => row.id,
    );

    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("move cycles and wraps", () => {
    popup.show([{ value: "A" }, { value: "B" }, { value: "C" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    popup.move(-1);
    popup.move(1);
    popup.move(1);
    popup.selectActive();
    expect(selected).toEqual(["B"]);
  });

  it("renders description on active item", () => {
    popup.show([{ value: "SUM", description: "Sum of a series of number and/or cells" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const item = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    const desc = item.querySelector(sel(CN.suggestionsItemDescription)) as HTMLElement;
    expect(desc).toBeTruthy();
    expect(desc.textContent).toBe("Sum of a series of number and/or cells");
  });

  it("item without description has no description element", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const item = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    expect(item.querySelector(sel(CN.suggestionsItemDescription))).toBeNull();
  });

  it("renders named-expression item with named class and range", () => {
    popup.show([{ value: "SummaryData", kind: "named", description: "Sheet1!A1:B5" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const item = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    expect(item.classList.contains(CN.suggestionsItemNamed)).toBe(true);
    const desc = item.querySelector(sel(CN.suggestionsItemDescription)) as HTMLElement;
    expect(desc?.textContent).toBe("Sheet1!A1:B5");
  });

  it("renders kbd-row by default (showKeyboardHelp: true)", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    expect(document.body.querySelector(sel(CN.suggestionsKbdRow))).toBeTruthy();
  });

  it("reads the kbd-row hints from the phrases and spaces them itself", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    expect(document.body.querySelector(sel(CN.suggestionsKbdRow))?.textContent).toBe(
      "Tab to accept. ↑↓ to navigate",
    );

    const german = new SuggestionsPopup(
      { onSelect: () => {}, onExplicitClose: () => {} },
      {},
      undefined,
      undefined,
      {
        ...DEFAULT_PHRASES,
        acceptSuggestionHint: "zum Übernehmen.",
        navigateSuggestionsHint: "zum Navigieren",
      },
    );

    german.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    expect(document.body.querySelectorAll(sel(CN.suggestionsKbdRow))[1]?.textContent).toBe(
      "Tab zum Übernehmen. ↑↓ zum Navigieren",
    );
    german.destroy();
  });

  it("omits kbd-row when showKeyboardHelp is false", () => {
    const noKbd = new SuggestionsPopup(
      { onSelect: () => {}, onExplicitClose: () => {} },
      { showKeyboardHelp: false },
    );
    noKbd.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    expect(document.body.querySelector(sel(CN.suggestionsKbdRow))).toBeNull();
    noKbd.destroy();
  });

  it("activates hovered row on mousemove with fresh coordinates", () => {
    popup.show([{ value: "A" }, { value: "B" }, { value: "C" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const rows = document.body.querySelectorAll(sel(CN.suggestionsItem));
    const lastRow = rows[2];
    if (!lastRow) {
      throw new Error("expected third suggestion row");
    }

    lastRow.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }));
    popup.selectActive();

    expect(selected).toEqual(["C"]);
  });

  it("keeps keyboard selection when a coordinate-identical mousemove follows", () => {
    popup.show([{ value: "A" }, { value: "B" }, { value: "C" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const rows = document.body.querySelectorAll(sel(CN.suggestionsItem));
    const firstRow = rows[0];
    if (!firstRow) {
      throw new Error("expected first suggestion row");
    }

    firstRow.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }),
    );
    popup.move(1);
    firstRow.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }),
    );
    popup.selectActive();

    expect(selected).toEqual(["B"]);
  });

  it("does not auto-scroll on hover-driven activation", () => {
    const scrollCalls: Element[] = [];
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function trackScroll() {
      scrollCalls.push(this);
    };

    try {
      popup.show([{ value: "A" }, { value: "B" }], {
        left: 0,
        top: 0,
        width: 0,
        height: 20,
        direction: "ltr",
      });
      scrollCalls.length = 0;
      const rows = document.body.querySelectorAll(sel(CN.suggestionsItem));
      const secondRow = rows[1];
      if (!secondRow) {
        throw new Error("expected second suggestion row");
      }

      secondRow.dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }),
      );

      expect(scrollCalls).toEqual([]);

      popup.move(-1);

      expect(scrollCalls.length).toBe(1);
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it("drops per-render row listeners on reopen, firing only the current row once", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const staleRow = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    popup.close();
    clickElement(staleRow);

    expect(selected).toEqual([]);

    popup.show([{ value: "AVG" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const freshRow = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    clickElement(freshRow);

    expect(selected).toEqual(["AVG"]);
  });

  it("keeps the suggestion unaccepted and the editor focused while a row is only pressed", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const row = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;
    const mouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });

    row.dispatchEvent(mouseDown);

    expect(mouseDown.defaultPrevented).toBe(true);
    expect(selected).toEqual([]);
    expect(popup.isVisible()).toBe(true);
  });

  it("accepts the clicked row, not the active one", () => {
    popup.show([{ value: "SUM" }, { value: "SUMIF" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const secondRow = document.body.querySelectorAll<HTMLElement>(sel(CN.suggestionsItem))[1];

    if (!secondRow) {
      throw new Error("expected a second row");
    }

    clickElement(secondRow);

    expect(selected).toEqual(["SUMIF"]);
    expect(popup.isVisible()).toBe(false);
  });

  it("accepts nothing when the press starts on one row and the click lands on another", () => {
    popup.show([{ value: "SUM" }, { value: "SUMIF" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });
    const [firstRow, secondRow] = Array.from(
      document.body.querySelectorAll<HTMLElement>(sel(CN.suggestionsItem)),
    );

    if (!firstRow || !secondRow) {
      throw new Error("expected two rows");
    }

    firstRow.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    secondRow.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));

    expect(selected).toEqual([]);
    expect(popup.isVisible()).toBe(true);
  });

  it("accepts a row clicked without a pointer press, as assistive tech sends", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const row = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;

    row.click();

    expect(selected).toEqual(["SUM"]);
  });

  it("accepts nothing on a click with no press on the same row", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });
    const row = document.body.querySelector(sel(CN.suggestionsItem)) as HTMLElement;

    row.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));

    expect(selected).toEqual([]);
  });

  it("scopes the listbox role to the option list with an accessible name", () => {
    popup.show([{ value: "SUM" }, { value: "SUMIF" }], {
      left: 0,
      top: 0,
      width: 0,
      height: 20,
      direction: "ltr",
    });

    const listbox = document.querySelector('[role="listbox"]') as HTMLElement;

    expect(listbox.classList.contains(CN.suggestionsList)).toBe(true);
    expect(listbox.getAttribute("aria-label")).toBe("Formula suggestions");

    for (const child of Array.from(listbox.children)) {
      expect(child.getAttribute("role")).toBe("option");
    }
  });

  it("keeps the keyboard help row outside the listbox", () => {
    popup.show([{ value: "SUM" }], { left: 0, top: 0, width: 0, height: 20, direction: "ltr" });

    const kbdRow = document.querySelector(sel(CN.suggestionsKbdRow)) as HTMLElement;

    expect(kbdRow.closest('[role="listbox"]')).toBeNull();
  });

  it("reuses pooled row elements across overlapping re-shows while open", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };

    popup.show([{ value: "SUM" }, { value: "SUMIF" }], anchor);
    const firstRows = Array.from(document.body.querySelectorAll(sel(CN.suggestionsItem)));

    popup.show([{ value: "SUM" }, { value: "SUMIFS" }], anchor);
    const secondRows = Array.from(document.body.querySelectorAll(sel(CN.suggestionsItem)));

    expect(secondRows).toHaveLength(2);
    expect(secondRows[0]).toBe(firstRows[0]);
    expect(secondRows[1]).toBe(firstRows[1]);
    expect(secondRows[1]?.textContent).toContain("SUMIFS");
  });

  it("selects via a single delegated listener after a pooled re-show", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };

    popup.show([{ value: "SUM" }, { value: "SUMIF" }], anchor);
    popup.show([{ value: "SUM" }, { value: "AVERAGE" }], anchor);

    const rows = document.body.querySelectorAll(sel(CN.suggestionsItem));
    const secondRow = rows[1];

    if (!secondRow) {
      throw new Error("expected second suggestion row");
    }

    clickElement(secondRow);

    expect(selected).toEqual(["AVERAGE"]);
  });

  it("hovers to a pooled row via delegation after a re-show", () => {
    const anchor = { left: 0, top: 0, width: 0, height: 20, direction: "ltr" as const };

    popup.show([{ value: "SUM" }, { value: "SUMIF" }], anchor);
    popup.show([{ value: "SUM" }, { value: "AVERAGE" }], anchor);

    const rows = document.body.querySelectorAll(sel(CN.suggestionsItem));
    const secondRow = rows[1];

    if (!secondRow) {
      throw new Error("expected second suggestion row");
    }

    secondRow.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, clientX: 42, clientY: 42 }),
    );
    popup.selectActive();

    expect(selected).toEqual(["AVERAGE"]);
  });
});
