import { deepActiveElement } from "./dom";

const FOCUSABLE_SELECTOR =
  'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export interface FocusTrapOptions {
  onExit?: () => void;
  exitKeys?: string[];
  wrap?: boolean;
}

export class FocusTrap {
  private readonly onExit: (() => void) | undefined;
  private readonly exitKeys: string[];
  private readonly wrap: boolean;

  constructor(
    private readonly root: HTMLElement,
    { onExit, exitKeys = ["Escape"], wrap = true }: FocusTrapOptions = {},
  ) {
    this.onExit = onExit;
    this.exitKeys = exitKeys;
    this.wrap = wrap;
  }

  private focusableElements(): HTMLElement[] {
    const candidates = this.root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);

    return Array.from(candidates).filter(
      (element) =>
        !element.hidden &&
        !(element as HTMLElement & { disabled?: boolean }).disabled &&
        element.getAttribute("aria-hidden") !== "true",
    );
  }

  private focusNext(backward = false): "moved" | "edge" | "none" {
    const focusables = this.focusableElements();

    if (focusables.length === 0) {
      return "none";
    }

    const currentIndex = focusables.indexOf(
      deepActiveElement(this.root.ownerDocument) as HTMLElement,
    );

    if (currentIndex === -1) {
      focusables[backward ? focusables.length - 1 : 0]?.focus();

      return "moved";
    }

    const step = backward ? -1 : 1;
    const nextIndex = currentIndex + step;

    if (!this.wrap && (nextIndex < 0 || nextIndex >= focusables.length)) {
      return "edge";
    }

    focusables[(nextIndex + focusables.length) % focusables.length]?.focus();

    return "moved";
  }

  focusFirst(): boolean {
    const first = this.focusableElements()[0];

    if (!first) {
      return false;
    }

    first.focus();

    return true;
  }

  hasFocus(): boolean {
    return this.root.contains(deepActiveElement(this.root.ownerDocument));
  }

  interceptKeydown(event: KeyboardEvent): void {
    if (this.exitKeys.includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      this.onExit?.();

      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const result = this.focusNext(event.shiftKey);

    if (result === "none" || (result === "edge" && !this.onExit)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (result === "edge") {
      this.onExit?.();
    }
  }
}
