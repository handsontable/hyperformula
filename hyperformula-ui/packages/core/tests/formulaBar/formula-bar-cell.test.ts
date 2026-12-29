import { beforeEach, describe, expect, it, vi } from "vitest";
import { FormulaBarCell } from "../../src/formulaBar/formulaBarCell";
import { CN } from "../../src/theme/classNames";
import { clickElement } from "../helpers";

function cell(knownFunctions = new Set(["SUM"]), onActivate = vi.fn()) {
  const formulaCell = new FormulaBarCell({ knownFunctions, onActivate });
  document.body.appendChild(formulaCell.root);
  const idleEl = formulaCell.root.querySelector(`.${CN.formulaBarIdle}`) as HTMLElement;

  return { container: formulaCell.root, formulaCell, onActivate, idleEl };
}

describe("FormulaBarCell", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("renders the fx icon", () => {
    const { container } = cell();

    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("renders idle formula with ref rainbow marks", () => {
    const { container, formulaCell } = cell();

    formulaCell.renderValue("=C2*C3");

    const marks = container.querySelectorAll("[data-ref-index]");
    expect(marks).toHaveLength(2);
    expect(marks[0]?.getAttribute("data-ref-index")).not.toBe(
      marks[1]?.getAttribute("data-ref-index"),
    );
    expect(container.textContent).toContain("=C2*C3");
  });

  it("does not color '=CONCATENATEA1' as a reference in the idle view", () => {
    const { container, formulaCell } = cell();

    formulaCell.renderValue("=CONCATENATEA1");

    expect(container.querySelectorAll("[data-ref-index]")).toHaveLength(0);
  });

  it("does not color a reference past referenceLimits in the idle view", () => {
    const formulaCell = new FormulaBarCell({
      knownFunctions: new Set(["SUM"]),
      onActivate: vi.fn(),
      referenceLimits: { maxRows: 10 },
    });

    formulaCell.renderValue("=A10+A11");

    const marks = formulaCell.root.querySelectorAll("[data-ref-index]");
    expect(Array.from(marks, (mark) => mark.textContent)).toEqual(["A10"]);
  });

  it("shows a comment after a reference within raised referenceLimits in the idle view", () => {
    const formulaCell = new FormulaBarCell({
      knownFunctions: new Set(["SUM"]),
      onActivate: vi.fn(),
      referenceLimits: { maxRows: 100_000 },
    });

    formulaCell.renderValue('=A50000 + N("note")');

    const marks = formulaCell.root.querySelectorAll("[data-ref-index]");
    expect(Array.from(marks, (mark) => mark.textContent)).toEqual(["A50000"]);
    expect(formulaCell.root.textContent).toContain("=A50000 // note");
  });

  it("keeps the N() call after a reference past referenceLimits in the idle view", () => {
    const formulaCell = new FormulaBarCell({
      knownFunctions: new Set(["SUM"]),
      onActivate: vi.fn(),
      referenceLimits: { maxColumns: 100 },
    });

    formulaCell.renderValue('=CW1 + N("note")');

    expect(formulaCell.root.querySelectorAll("[data-ref-index]")).toHaveLength(0);
    expect(formulaCell.root.textContent).toContain('=CW1 + N("note")');
  });

  it("marks unknown functions", () => {
    const { container, formulaCell } = cell(new Set(["SUM"]));

    formulaCell.renderValue("=NOPE(1)");

    expect(container.querySelector(".hfe-token--fn-unknown")).not.toBeNull();
  });

  it("toggles overlay visibility without touching idle content", () => {
    const { formulaCell } = cell();

    formulaCell.setOverlayVisible(true);
    expect(formulaCell.overlayMount.hidden).toBe(false);

    formulaCell.setOverlayVisible(false);
    expect(formulaCell.overlayMount.hidden).toBe(true);
  });

  it("fires onActivate on idle click and stops propagation", () => {
    const { container, formulaCell, onActivate } = cell();
    const outerListener = vi.fn();

    document.body.addEventListener("mousedown", outerListener);
    document.body.addEventListener("click", outerListener);
    formulaCell.renderValue("=1");
    const idle = container.querySelector(".hfe-formula-bar__idle") as HTMLElement;
    clickElement(idle);
    document.body.removeEventListener("mousedown", outerListener);
    document.body.removeEventListener("click", outerListener);

    expect(onActivate).toHaveBeenCalledOnce();
    expect(outerListener).not.toHaveBeenCalled();
  });

  it("exposes the idle cell as a focusable textbox placeholder", () => {
    const { idleEl } = cell();

    expect(idleEl.getAttribute("tabindex")).toBe("0");
    expect(idleEl.getAttribute("aria-label")).toBe("Formula input");
    expect(idleEl.getAttribute("role")).toBe("textbox");
    expect(idleEl.getAttribute("aria-readonly")).toBeNull();
  });

  it("exposes the idle formula value to assistive technology", () => {
    const { container, formulaCell } = cell();

    formulaCell.renderValue("=SUM(A1)");

    const idleOverlayRoot = container.querySelector(".hfe-formula-bar__idle .hfe-overlay");

    expect(idleOverlayRoot?.getAttribute("aria-hidden")).toBeNull();
    expect(container.querySelector(".hfe-formula-bar__idle")?.textContent).toContain("=SUM(A1)");
  });

  it("does not activate on focus", () => {
    const { idleEl, onActivate } = cell();

    idleEl.focus();
    idleEl.dispatchEvent(new FocusEvent("focus"));

    expect(onActivate).not.toHaveBeenCalled();
  });

  it("does not activate on a bare mouse press, only on the click that follows", () => {
    const { idleEl, onActivate } = cell();
    const mouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });

    idleEl.dispatchEvent(mouseDown);

    expect(mouseDown.defaultPrevented).toBe(true);
    expect(onActivate).not.toHaveBeenCalled();

    idleEl.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));

    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it.each(["Enter", "F2"])("activates on %s and consumes the key", (key) => {
    const { idleEl, onActivate } = cell();
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });

    idleEl.dispatchEvent(event);

    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    "a",
    "=",
    "1",
    " ",
  ])("activates on the printable key %j and hands the character over", (key) => {
    const { idleEl, onActivate } = cell();
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });

    idleEl.dispatchEvent(event);

    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledWith(key);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    { key: "Tab" },
    { key: "Tab", shiftKey: true },
    { key: "ArrowLeft" },
    { key: "Escape" },
    { key: "c", ctrlKey: true },
    { key: "v", metaKey: true },
  ])("does not activate on $key with ctrl $ctrlKey, meta $metaKey, shift $shiftKey", (init) => {
    const { idleEl, onActivate } = cell();
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });

    idleEl.dispatchEvent(event);

    expect(onActivate).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("does not activate on a key pressed during IME composition", () => {
    const { idleEl, onActivate } = cell();

    idleEl.dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", isComposing: true, bubbles: true }),
    );

    expect(onActivate).not.toHaveBeenCalled();
  });

  it("activates on an AltGraph character, which reports Ctrl and Alt together", () => {
    const { idleEl, onActivate } = cell();

    idleEl.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ą", ctrlKey: true, altKey: true, bubbles: true }),
    );

    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it("does not activate on Ctrl+Enter or a Ctrl or Cmd shortcut", () => {
    const { idleEl, onActivate } = cell();

    for (const init of [
      { key: "Enter", ctrlKey: true },
      { key: "c", ctrlKey: true },
      { key: "v", metaKey: true },
    ]) {
      idleEl.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true }));
    }

    expect(onActivate).not.toHaveBeenCalled();
  });

  it("removes the placeholder from the tab order while the overlay editor is shown", () => {
    const { idleEl, formulaCell } = cell();

    formulaCell.setOverlayVisible(true);
    expect(idleEl.getAttribute("tabindex")).toBe("-1");

    formulaCell.setOverlayVisible(false);
    expect(idleEl.getAttribute("tabindex")).toBe("0");
  });

  it("hides the idle textbox from assistive tech while the overlay editor is shown", () => {
    const { idleEl, formulaCell } = cell();

    formulaCell.setOverlayVisible(true);
    expect(idleEl.getAttribute("aria-hidden")).toBe("true");
    expect(idleEl.getAttribute("tabindex")).toBe("-1");

    formulaCell.setOverlayVisible(false);
    expect(idleEl.getAttribute("aria-hidden")).toBeNull();
    expect(idleEl.getAttribute("tabindex")).toBe("0");
  });
});
